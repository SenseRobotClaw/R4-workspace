"""验证干净目录中的外部应用、最终 IPK 和失败边界。"""
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest

CLI = Path(__file__).resolve().parents[1] / "tools/r4-app.py"


class StandaloneProjectTest(unittest.TestCase):
    def run_cli(self, cwd, *args, lang="zh-CN"):
        return subprocess.run([sys.executable, "-B", str(CLI), *args], cwd=cwd,
                              text=True, capture_output=True, env={**os.environ, "R4_LANG": lang})

    def test_standalone_project_has_reproducible_static_ipk(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for args in (("create", "lesson", "--example", "move-letter-block"),
                         ("check", "lesson"), ("package", "lesson", "build"),
                         ("package", "lesson", "repeat")):
                result = self.run_cli(root, *args)
                self.assertEqual(result.returncode, 0, result.stderr)
            ipk = next((root / "build").glob("*.ipk"))
            digest = hashlib.sha256(ipk.read_bytes()).hexdigest()
            self.assertIn(digest, result.stdout)
            self.assertEqual(ipk.read_bytes(), (root / "repeat" / ipk.name).read_bytes())
            with tarfile.open(ipk) as package:
                with tarfile.open(fileobj=io.BytesIO(package.extractfile("./data.tar.gz").read())) as data:
                    prefix = "./usr/share/web-apps/lesson/"
                    manifest = json.load(data.extractfile(prefix + "app.json"))
                    self.assertEqual(manifest["id"], "lesson")
                    self.assertEqual(manifest["permissions"], [
                        "input.keys", "device.read", "vision.observe", "arm.motion",
                        "arm.pieceTransfer", "storage.read", "storage.write",
                    ])
                    targets = {entry.name.removeprefix(prefix) for entry in data if entry.isfile()}
                    declared = json.loads((root / "lesson/r4.config.json").read_text())["include"]
                    self.assertEqual(targets, set(declared))
            conflict = self.run_cli(root, "package", "lesson", "build")
            self.assertNotEqual(conflict.returncode, 0)
            self.assertIn("--force", conflict.stderr)
            self.assertEqual(self.run_cli(root, "package", "lesson", "build", "--force").returncode, 0)
            for name in ("sdk.js", "app-lifecycle.js", "README.md", "AGENTS.md", "CHANGELOG.md"):
                self.assertTrue((root / "lesson" / name).is_file(), name)
            self.assertTrue((root / "lesson/.git").is_dir())


    def test_missing_relative_resource_blocks_packaging(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            result = self.run_cli(root, "create", "lesson")
            self.assertEqual(result.returncode, 0, result.stderr)
            page = root / "lesson/index.html"
            page.write_text(page.read_text().replace("./style.css", "./missing.css"))
            result = self.run_cli(root, "package", "lesson", "build")
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("missing.css", result.stderr)
            self.assertFalse((root / "build").exists())


    def test_legacy_source_uses_locked_assets_without_rewriting_project(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            result = self.run_cli(root, "create", "lesson", "--example", "move-letter-block", "--no-git")
            self.assertEqual(result.returncode, 0, result.stderr)
            app = root / "lesson"
            (app / "r4.config.json").rename(app / "app-package.json")
            for name in ("sdk.js", "app-lifecycle.js"):
                (app / name).unlink()
            result = self.run_cli(root, "check", "lesson")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertFalse((app / "sdk.js").exists())
            self.assertFalse((app / ".git").exists())

    def test_app_init_and_host_tests_with_pomodoro_permissions(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            result = self.run_cli(root, "app", "init", "pomodoro", "--no-git")
            self.assertEqual(result.returncode, 0, result.stderr)
            app = root / "pomodoro"
            self.assertTrue((app / "plan.md").is_file())
            self.assertTrue((app / "agents.local.md").is_file())
            self.assertIn("agents.local.md", (app / ".gitignore").read_text().splitlines())
            self.assertEqual(json.loads((app / "app.json").read_text())["permissions"],
                             ["input.keys", "audio.play", "device.read", "storage.read", "storage.write"])

            result = self.run_cli(root, "test", "pomodoro")
            self.assertEqual(result.returncode, 0, result.stderr)
            evidence = json.loads(result.stdout)
            self.assertEqual(evidence["mode"], "host")
            self.assertEqual(evidence["tests"], 11)
            self.assertFalse(evidence["deviceVerified"])

            (app / "timer.js").unlink()
            result = self.run_cli(root, "test", "pomodoro")
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("timer.js", result.stderr)

    def test_locale_controls_help_errors_and_project_defaults(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            help_text = self.run_cli(root, "--help", lang="en")
            self.assertIn("Build a local IPK", help_text.stdout)
            absent = self.run_cli(root, "check", "missing", lang="en")
            self.assertEqual(absent.returncode, 1)
            self.assertIn("The project must contain", absent.stderr)
            self.assertIn("项目需要", self.run_cli(root, "check", "missing").stderr)
            result = self.run_cli(root, "app", "init", "english-app", "--template", "js",
                                  "--lang", "en", "--no-git")
            self.assertEqual(result.returncode, 0, result.stderr)
            app = root / "english-app"
            self.assertIn("Implementation plan", (app / "plan.md").read_text())
            self.assertIn("App Agent Instructions", (app / "AGENTS.md").read_text())
            self.assertIn('data-r4-language="en"', (app / "index.html").read_text())
            self.assertTrue((app / "app-i18n.js").is_file())
            zh = self.run_cli(root, "app", "init", "chinese-app", "--template", "ts-vite",
                              "--lang", "zh-CN", "--no-git", lang="en")
            self.assertEqual(zh.returncode, 0, zh.stderr)
            self.assertIn("Next, run npm ci", zh.stdout)
            self.assertIn("实施计划", (root / "chinese-app/plan.md").read_text())
            self.assertIn('data-r4-language="zh-CN"', (root / "chinese-app/index.html").read_text())

    def test_typegen_snapshot(self):
        result = self.run_cli(CLI.parent, "typegen", "--check")
        self.assertEqual(result.returncode, 0, result.stderr)
