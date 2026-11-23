"""验证干净目录中的外部应用、最终 IPK 和失败边界。"""
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tarfile
import tempfile
import unittest

CLI = Path(__file__).resolve().parents[1] / "tools/r4-app.py"


class StandaloneProjectTest(unittest.TestCase):
    def run_cli(self, cwd, *args):
        return subprocess.run([sys.executable, "-B", str(CLI), *args], cwd=cwd,
                              text=True, capture_output=True)

    def test_standalone_project_has_reproducible_static_ipk(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for args in (("create", "lesson", "--example", "move-and-verify"),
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
                    self.assertEqual(manifest["permissions"], ["input.keys"])
                    targets = {entry.name.removeprefix(prefix) for entry in data if entry.isfile()}
                    declared = json.loads((root / "lesson/app-package.json").read_text())["include"]
                    self.assertEqual(targets, set(declared))
            self.assertNotEqual(self.run_cli(root, "package", "lesson", "build").returncode, 0)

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
