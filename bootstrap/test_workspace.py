"""Exercise signed Git release updates beside an independently managed App."""

import hashlib
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]


class WorkspaceUpdateTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.origin = self.root / "upstream"
        self.origin.mkdir()
        self.workspace = self.root / "r4-workspace"
        self.key = self.root / "signing-key"
        self.run_cmd("ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(self.key))
        self.signers = self.root / "signers"
        self.signers.write_text("release@example.invalid " + self.key.with_suffix(".pub").read_text())
        self.git(self.origin, "init", "--quiet", "--initial-branch=main")
        self.git(self.origin, "config", "user.name", "R4 Test")
        self.git(self.origin, "config", "user.email", "release@example.invalid")
        self.git(self.origin, "config", "gpg.format", "ssh")
        self.git(self.origin, "config", "user.signingkey", str(self.key))
        shutil.copy(ROOT / ".gitignore", self.origin)
        (self.origin / "bootstrap").mkdir()
        shutil.copy(ROOT / "bootstrap/workspace.py", self.origin / "bootstrap")
        (self.origin / "kit").mkdir()
        (self.origin / "kit/cli.txt").write_text("release 1\n")
        self.git(self.origin, "add", ".")
        self.release("v1.0.0")
        self.run_cmd("git", "clone", "--quiet", "--branch", "v1.0.0", str(self.origin), str(self.workspace))
        self.git(self.workspace, "config", "gpg.format", "ssh")
        self.git(self.workspace, "config", "gpg.ssh.allowedSignersFile", str(self.signers))
        self.app = self.workspace / "apps/board"
        self.app.mkdir(parents=True)
        self.git(self.app, "init", "--quiet")
        self.design = self.app / "design.js"
        self.design.write_text("original design\n")
        self.git(self.app, "add", ".")
        self.git(self.app, "-c", "user.name=Designer", "-c", "user.email=design@example.invalid",
                 "commit", "-qm", "Initial App")
        self.design.write_text("staged design\n")
        self.git(self.app, "add", "design.js")
        self.design.write_text("unstaged design\n")
        (self.app / "board.svg").write_bytes(b"<svg/>\n")
        self.before = self.snapshot()
        for directory in ("references", "kit/examples/local", "output", ".r4"):
            path = self.workspace / directory
            path.mkdir(parents=True)
            (path / "user-file").write_text(directory)

    def run_cmd(self, *arguments, ok=True):
        result = subprocess.run(arguments, capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result.stdout if ok else result.stderr

    def git(self, repo, *arguments):
        return self.run_cmd("git", "-C", str(repo), *arguments)

    def release(self, tag):
        self.git(self.origin, "commit", "-qm", tag)
        self.git(self.origin, "tag", "-s", "-m", tag, tag)

    def workspace_command(self, *args, ok=True):
        return self.run_cmd(sys.executable, str(self.workspace / "bootstrap/workspace.py"), *args, ok=ok)

    def snapshot(self):
        return (self.git(self.app, "rev-parse", "HEAD"), self.git(self.app, "status", "--porcelain=v1", "-uall"),
                self.git(self.app, "diff", "HEAD", "--binary"), self.git(self.app, "diff", "--cached", "--binary"),
                {str(path.relative_to(self.app)): hashlib.sha256(path.read_bytes()).hexdigest()
                 for path in self.app.rglob("*") if path.is_file() and ".git" not in path.relative_to(self.app).parts})

    def new_release(self):
        (self.origin / "kit/cli.txt").write_text("release 2\n")
        self.git(self.origin, "add", "kit/cli.txt")
        self.release("v1.1.0")

    def test_signed_update_and_offline_archive_preserve_app(self):
        self.new_release()
        self.workspace_command("update", "v1.1.0")
        self.assertEqual((self.workspace / "kit/cli.txt").read_text(), "release 2\n")
        self.assertIn("v1.1.0", self.workspace_command("status"))
        self.assertEqual(self.snapshot(), self.before)
        self.assertFalse((self.workspace / ".r4/kits").exists())
        for directory in ("references", "kit/examples/local", "output", ".r4"):
            self.assertEqual((self.workspace / directory / "user-file").read_text(), directory)
        output = self.root / "offline"
        self.workspace_command("archive", "v1.1.0", "--output", str(output))
        with ZipFile(output / "r4-workspace-1.1.0.zip") as archive:
            self.assertEqual(archive.read("R4-Workspace/kit/cli.txt"), b"release 2\n")
            self.assertNotIn("R4-Workspace/apps/", archive.namelist())

    @unittest.skipUnless(shutil.which("git-lfs"), "requires Git LFS")
    def test_offline_archive_hydrates_tagged_lfs_object_and_fails_on_missing_or_corrupt_cache(self):
        for repo in (self.origin, self.workspace):
            self.git(repo, "config", "lfs.storage", str(repo / ".git/lfs"))
        self.git(self.origin, "lfs", "install", "--local")
        (self.origin / ".gitattributes").write_text("packages/releases/*.tar.gz filter=lfs diff=lfs merge=lfs -text\n")
        relative = "packages/releases/web-platform-fixture.tar.gz"
        payload = b"full offline platform tar.gz fixture\n" * 128
        binary = self.origin / relative
        binary.parent.mkdir(parents=True)
        binary.write_bytes(payload)
        self.git(self.origin, "add", ".gitattributes", relative)
        self.release("v1.1.0")
        self.workspace_command("update", "v1.1.0")
        pointer = self.git(self.workspace, "show", "v1.1.0:" + relative)
        self.assertIn("version https://git-lfs.github.com/spec/v1", pointer)
        oid = hashlib.sha256(payload).hexdigest()
        def cached(repo):
            env = self.git(repo, "lfs", "env")
            media = next(line.split("=", 1)[1] for line in env.splitlines() if line.startswith("LocalMediaDir="))
            return Path(media) / oid[:2] / oid[2:4] / oid
        target = cached(self.workspace)
        # A system-wide LFS filter may already have hydrated the merge checkout.
        target.unlink(missing_ok=True)
        missing = self.root / "missing"
        self.assertIn("缺少所选发行", self.workspace_command("archive", "v1.1.0", "--output", str(missing), ok=False))
        self.assertFalse(list(missing.glob("*.zip")))
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(cached(self.origin), target)
        # Archive must use the selected tag's object even when checkout content differs.
        local = self.workspace / relative
        local.write_bytes(b"user checkout content")
        output = self.root / "hydrated"
        self.workspace_command("archive", "v1.1.0", "--output", str(output))
        with ZipFile(output / "r4-workspace-1.1.0.zip") as archive:
            self.assertEqual(archive.read("R4-Workspace/" + relative), payload)
        self.assertEqual(local.read_bytes(), b"user checkout content")
        self.assertEqual(self.snapshot(), self.before)
        target.write_bytes(b"x" * len(payload))
        corrupt = self.root / "corrupt"
        self.assertIn("摘要不匹配", self.workspace_command("archive", "v1.1.0", "--output", str(corrupt), ok=False))
        self.assertFalse(list(corrupt.glob("*.zip")))

    def test_update_rejects_release_covering_user_paths_and_keeps_workspace_clean(self):
        path = self.origin / "apps/board"
        path.mkdir(parents=True)
        (path / "design.js").write_text("would overwrite design\n")
        self.git(self.origin, "add", "-f", "apps/board/design.js")
        self.release("v1.1.0")
        self.assertIn("受保护路径", self.workspace_command("update", "v1.1.0", ok=False))
        self.assertIn("v1.0.0", self.workspace_command("status"))
        self.assertEqual(self.snapshot(), self.before)

    def test_dirty_workspace_and_unsigned_release_are_blocked(self):
        self.new_release()
        cli = self.workspace / "kit/cli.txt"
        cli.write_text("local adjustment\n")
        self.assertIn("未提交", self.workspace_command("update", "v1.1.0", ok=False))
        self.assertEqual(cli.read_text(), "local adjustment\n")
        cli.write_text("release 1\n")
        self.git(self.origin, "tag", "-a", "-m", "unsigned release", "v1.2.0")
        self.workspace_command("update", "v1.2.0", ok=False)
        self.assertIn("v1.0.0", self.workspace_command("status"))
        self.assertEqual(self.snapshot(), self.before)
