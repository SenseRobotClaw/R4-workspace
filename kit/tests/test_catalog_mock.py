import hashlib
from http.client import HTTPConnection
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from threading import Thread
import unittest
from unittest.mock import patch
from zipfile import ZipFile

KIT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(KIT / "tools"))
from catalog import publish
from mock_device import METHODS, MockDevice
from sdk_http import RpcError, serve_app


class MockTest(unittest.TestCase):
    def setUp(self):
        self.catalog = json.loads((KIT / "sdk/capabilities.json").read_text())["methods"]

    def test_fixture_permissions_revision_and_fault(self):
        device = MockDevice(self.catalog, {"device.read", "storage.read", "storage.write"})
        self.assertEqual(device.invoke("device.getCapabilities", {})["runtimeMode"], "mock")
        self.assertEqual(device.invoke("storage.getRecord", {"key": "a"}), {"found": False, "revision": 0})
        self.assertEqual(device.invoke("storage.putRecord", {"key": "a", "expectedRevision": 0, "value": 7}),
                         {"revision": 1})
        with self.assertRaisesRegex(RpcError, "版本冲突"):
            device.invoke("storage.putRecord", {"key": "a", "expectedRevision": 0, "value": 9})
        self.assertEqual(device.invoke("storage.getRecord", {"key": "a"})["value"], 7)
        with self.assertRaisesRegex(RpcError, "未声明"):
            device.invoke("camera.getStatus", {})
        failed = MockDevice(self.catalog, {"tts.speak"}, "tts.speak:TIMEOUT")
        with self.assertRaises(RpcError) as result:
            failed.invoke("tts.speak", {"text": "sample"})
        self.assertEqual(result.exception.code, "TIMEOUT")
        with self.assertRaisesRegex(RpcError, "未实现"):
            device.invoke("arm.home", {})

    def test_rpc_uses_same_origin_token_and_never_reaches_a_device(self):
        allowed = {"device.read", "camera.read", "tts.speak", "storage.read", "system.read", "game.play"}
        device = MockDevice(self.catalog, allowed)
        try:
            server = serve_app({"index.html": b"fixture"}, "index.html", allowed, 0, device.invoke, METHODS)
        except PermissionError:
            self.skipTest("loopback sockets unavailable")
        with server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            connection = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
            try:
                connection.request("GET", "/session")
                response = connection.getresponse()
                self.assertEqual(response.status, 200)
                session = json.load(response)
                self.assertEqual(session["runtimeMode"], "mock")
                headers = {"Content-Type": "application/json", "X-SDK-Token": session["token"]}
                request = json.dumps({"method": "camera.getStatus", "params": {}})
                connection.request("POST", "/rpc", body=request, headers=headers)
                response = connection.getresponse()
                self.assertEqual(response.status, 403)
                response.read()
                headers["Origin"] = server.origin
                for method, params in {
                    "camera.getStatus": {}, "tts.speak": {"text": "示例"},
                    "storage.getRecord": {"key": "a"}, "system.getVersions": {}, "game.list": {},
                }.items():
                    connection.request("POST", "/rpc", json.dumps({"method": method, "params": params}), headers)
                    response = connection.getresponse()
                    self.assertEqual(response.status, 200)
                    self.assertIn("result", json.load(response))
            finally:
                connection.close()
                server.shutdown()
                thread.join()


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
            original = bundle.read_bytes()
            with ZipFile(bundle) as archive:
                package = root / "app.ipk"
                package.write_bytes(archive.read("app.ipk"))
                manifest = json.loads(archive.read("manifest.json"))

            def fail_copy(_source, destination):
                destination.write(b"partial")
                raise OSError("interrupted copy")

            with patch("catalog.shutil.copyfileobj", side_effect=fail_copy):
                with self.assertRaisesRegex(OSError, "interrupted copy"):
                    publish(root / "write-failure", package, {"id": "timer", "version": "0.1.0",
                                                             "permissions": manifest["permissions"]},
                            manifest["dependencies"], key)
            self.assertFalse((root / "write-failure/timer@0.1.0.zip").exists())
            repeated = cli("publish", "timer", "--catalog", "catalog", "--key", str(key))
            self.assertNotEqual(repeated.returncode, 0)
            self.assertIn("拒绝覆盖", repeated.stderr)
            self.assertEqual(bundle.read_bytes(), original)
            identifier = f"{manifest['appId']}@{manifest['version']}"
            args = ("install", identifier, "--dev", "--catalog", "catalog", "--allowed-signers",
                    str(trust), "--signer", "fixture", "--target")
            blocked = root / "blocked"
            blocked.mkdir()
            (blocked / "device-state.json").write_text('{"running": false, "busy": true, "outcomeUnknown": false}')
            rejected = cli(*args, "blocked")
            self.assertIn("忙碌", rejected.stderr)
            self.assertFalse((blocked / identifier).exists())
            target = root / "target"
            target.mkdir()
            lock = target / ".r4-install.lock"
            lock.mkdir()
            locked = cli(*args, "target")
            self.assertNotEqual(locked.returncode, 0)
            self.assertIn("rmdir", locked.stderr)
            self.assertTrue(lock.is_dir())
            self.assertFalse((target / identifier).exists())
            lock.rmdir()
            result = cli(*args, "target")
            self.assertEqual(result.returncode, 0, result.stderr)
            receipt = json.loads(result.stdout)
            self.assertEqual(receipt["mode"], "file-simulation")
            self.assertFalse(receipt["deviceVerified"])
            ipk = target / identifier / "app.ipk"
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
