import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

KIT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(KIT / "tools"))

@unittest.skipUnless(shutil.which("ssh-keygen"), "requires OpenSSH signing")
class CatalogTest(unittest.TestCase):
    def test_publish_and_install_fixture_reject_tampering(self):
        with tempfile.TemporaryDirectory() as work:
            root = Path(work)
            key = root / "key"
            subprocess.run(["ssh-keygen", "-t", "ed25519", "-N", "", "-q", "-f", str(key)], check=True)
            trust = root / "allowed_signers"
            trust.write_text("fixture " + key.with_suffix(".pub").read_text(), encoding="utf-8")

            def cli(*args):
                return subprocess.run([sys.executable, "-B", str(KIT / "tools/r4-app.py"), *args],
                                      cwd=root, capture_output=True, text=True, timeout=30)

            result = cli("app", "init", "timer", "--no-git")
            self.assertEqual(result.returncode, 0, result.stderr)
            result = cli("publish", "timer", "--catalog", "catalog", "--key", str(key))
            self.assertEqual(result.returncode, 0, result.stderr)
            bundle = Path(result.stdout.strip())
            args = ("install", "timer@0.1.0", "--dev", "--catalog", "catalog", "--allowed-signers",
                    str(trust), "--signer", "fixture", "--target")
            blocked = root / "blocked"
            blocked.mkdir()
            (blocked / "device-state.json").write_text('{"running": false, "busy": true, "outcomeUnknown": false}')
            rejected = cli(*args, "blocked")
            self.assertIn("忙碌", rejected.stderr)
            self.assertFalse((blocked / "timer@0.1.0").exists())
            result = cli(*args, "target")
            self.assertEqual(result.returncode, 0, result.stderr)
            receipt = json.loads(result.stdout)
            self.assertEqual(receipt["mode"], "file-simulation")
            self.assertFalse(receipt["deviceVerified"])
            ipk = root / "target/timer@0.1.0/app.ipk"
            self.assertEqual(receipt["sha256"], hashlib.sha256(ipk.read_bytes()).hexdigest())
            self.assertNotEqual(cli(*args, "target").returncode, 0)
            with ZipFile(bundle) as archive:
                files = {name: archive.read(name) for name in archive.namelist()}
            for name, message in (("manifest.json", "签名校验失败"), ("app.ipk", "SHA-256 不匹配")):
                with ZipFile(bundle, "w") as archive:
                    for entry, data in files.items():
                        archive.writestr(entry, data + b"\n" if entry == name else data)
                result = cli(*args, "forbidden")
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(message, result.stderr)
                self.assertFalse((root / "forbidden").exists())
