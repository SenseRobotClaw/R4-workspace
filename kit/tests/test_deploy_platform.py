"""Run deployment decisions end to end with a local signed release and fake device."""

import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile


KIT = Path(__file__).resolve().parents[1]
CONTRACT_VERSION = json.loads((KIT / "platform.lock.json").read_text(encoding="utf-8"))["contract"]["version"]
OLD = {"sdk-service": "0.3.0-r70", "sdk-plugin-piece-placement": "0.3.0-r60", "web-runtime": "0.3.0-r127"}
NEW = {"sdk-service": "0.3.0-r79", "sdk-plugin-piece-placement": "0.3.0-r69", "web-runtime": "0.3.0-r138"}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class DeployPlatformTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.workspace = self.root / "workspace"
        self.workspace.mkdir()
        self.app = self.workspace / "apps/board-game"
        self.run_cmd(sys.executable, str(KIT / "tools/r4-app.py"), "create", str(self.app),
                     "--example", "move-letter-block")
        self.ipk_dir = self.workspace / "output"
        self.run_cmd(sys.executable, str(KIT / "tools/r4-app.py"), "package",
                     str(self.app), str(self.ipk_dir))
        self.ipk = next(self.ipk_dir.glob("*.ipk"))
        self.git("init", "--quiet")
        self.git("add", ".")
        self.git("-c", "user.name=R4 Test", "-c", "user.email=r4@example.invalid", "commit", "-qm", "Initial app")
        task = self.app / "app.js"
        task.write_text(task.read_text() + "\n// staged design\n")
        self.git("add", "app.js")
        task.write_text(task.read_text() + "\n// user working design\n")
        (self.app / "board-sketch.svg").write_text("<svg/>\n")
        self.before = self.snapshot()
        self.adapter = self.root / "mock-device.py"
        shutil.copyfile(KIT / "tests/fixtures/mock-device.py", self.adapter)
        self.adapter.chmod(0o755)
        self.device = self.root / "device.json"
        self.config = self.root / "platform-compat.json"
        self.bundle = self.root / "platform.zip"

    def run_cmd(self, *command, ok=True):
        result = subprocess.run(command, capture_output=True, text=True)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result.stdout if ok else result.stderr

    def git(self, *args):
        return self.run_cmd("git", "-C", str(self.app), *args)

    def snapshot(self):
        return (self.git("rev-parse", "HEAD"), self.git("status", "--porcelain=v1", "-uall"),
                self.git("diff", "HEAD", "--binary"), self.git("diff", "--cached", "--binary"),
                {str(path.relative_to(self.app)): sha(path) for path in self.app.rglob("*")
                 if path.is_file() and ".git" not in path.relative_to(self.app).parts})

    def set_device(self, packages):
        self.device.write_text(json.dumps({
            "deviceId": "fixture", "model": "R4-test", "architecture": "test-a53",
            "bootId": "boot-1", "platformGeneration": "generation-1", "state": "running",
            "busy": False, "outcomeUnknown": False, "otherController": False, "packages": packages,
        }))

    def configure(self):
        update = {"id": "2030.1.2", "packages": NEW, "upgradeFrom": [OLD],
                  "url": None, "sha256": sha(self.bundle) if self.bundle.exists() else "0" * 64,
                  "signature": {"signer": "r4-test", "allowedSigners": "allowed-signers"}}
        self.config.write_text(json.dumps({
            "schemaVersion": 1, "sdkContractVersion": CONTRACT_VERSION, "profiles": [
                {"model": "R4-test", "architecture": "test-a53",
                 "compatible": [{"id": update["id"], "packages": NEW}], "update": update}
            ],
        }))

    def signed_release(self, *, valid_signature=True):
        key = self.root / "key"
        self.run_cmd("ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key))
        (self.root / "allowed-signers").write_text("r4-test " + key.with_suffix(".pub").read_text())
        files = {name + ".ipk": f"fixture {name} {version}\n".encode() for name, version in NEW.items()}
        manifest = self.root / "manifest.json"
        manifest.write_text(json.dumps({
            "schemaVersion": 1, "release": "2030.1.2", "sdkContractVersion": CONTRACT_VERSION,
            "model": "R4-test", "architecture": "test-a53", "packages": [
                {"name": name, "version": version, "file": name + ".ipk",
                 "sha256": hashlib.sha256(files[name + ".ipk"]).hexdigest()}
                for name, version in NEW.items()
            ],
        }))
        self.run_cmd("ssh-keygen", "-Y", "sign", "-f", str(key),
                     "-n", "r4-platform-release", str(manifest))
        with ZipFile(self.bundle, "w") as archive:
            archive.write(manifest, manifest.name)
            signature = manifest.with_suffix(".json.sig")
            archive.writestr(signature.name, signature.read_bytes() if valid_signature else b"invalid")
            for name, payload in files.items():
                archive.writestr(name, payload)

    def deploy(self, *args, ok=True):
        output = self.run_cmd(
            sys.executable, str(KIT / "tools/deploy-app.py"), "--workspace", str(self.workspace),
            "--target", "fixture", "--adapter", str(self.adapter), "--app", str(self.ipk),
            "--sha256", sha(self.ipk), "--compat", str(self.config), *args, ok=ok,
        )
        return json.loads(output) if ok else output

    def operations(self):
        return (self.root / "operations").read_text().splitlines()

    def test_compatible_deploys_without_fetch_and_reuses_daily_check(self):
        self.set_device(NEW)
        self.configure()
        self.assertEqual(self.deploy("--apply")["status"], "deployed")
        self.assertEqual(self.operations(), ["preflight", "inspect", "deploy-app"])
        self.assertFalse(self.deploy("--apply")["platformUpdated"])
        self.assertEqual(self.operations()[-2:], ["preflight", "deploy-app"])
        device = json.loads(self.device.read_text())
        device["platformGeneration"] = "generation-2"
        self.device.write_text(json.dumps(device))
        self.deploy("--apply")
        self.assertEqual(self.operations()[-3:], ["preflight", "inspect", "deploy-app"])
        cache = next((self.workspace / ".r4/device-checks").glob("*.json"))
        record = json.loads(cache.read_text())
        record["checkedAt"] = 1
        cache.write_text(json.dumps(record))
        self.deploy("--apply")
        self.assertEqual(self.operations()[-3:], ["preflight", "inspect", "deploy-app"])
        self.deploy("--refresh", "--apply")
        self.assertEqual(self.operations()[-3:], ["preflight", "inspect", "deploy-app"])
        self.assertFalse((self.workspace / ".r4/platform").exists())
        self.assertEqual(self.snapshot(), self.before)

    def test_older_device_requires_approval_then_syncs_signed_release(self):
        self.set_device(OLD)
        self.signed_release()
        self.configure()
        plan = self.deploy("--apply", "--bundle", str(self.bundle))
        self.assertEqual(plan["status"], "update-required")
        self.assertFalse((self.workspace / ".r4/platform").exists())
        self.assertIn("重新确认", self.deploy("--apply", "--approve-update", "invalid",
                                            "--bundle", str(self.bundle), ok=False))
        self.assertNotIn("sync", self.operations())
        result = self.deploy("--apply", "--approve-update", plan["approval"], "--bundle", str(self.bundle))
        self.assertTrue(result["platformUpdated"])
        self.assertEqual(self.operations()[-4:], ["inspect", "sync", "inspect", "deploy-app"])
        self.assertEqual((self.root / "installed-app.ipk").read_bytes(), self.ipk.read_bytes())
        newest = max((self.workspace / ".r4/logs").glob("*.jsonl"))
        entries = [json.loads(line) for line in newest.read_text().splitlines()]
        self.assertIn({"stage": "sync", "event": "adapter.completed"},
                      [{k: entry[k] for k in ("stage", "event") if k in entry} for entry in entries])
        self.assertTrue(next(entry["platformUpdated"] for entry in entries
                             if entry["event"] == "deployment.completed"))
        self.assertNotIn(str(self.root), newest.read_text())
        self.assertEqual(json.loads(self.device.read_text())["packages"], NEW)
        cached = self.workspace / ".r4/platform/2030.1.2/platform.zip"
        self.assertEqual(sha(cached), sha(self.bundle))
        self.assertEqual(self.snapshot(), self.before)

    def test_invalid_signature_stops_before_device_write(self):
        self.set_device(OLD)
        self.signed_release(valid_signature=False)
        self.configure()
        plan = self.deploy()
        error = self.deploy("--apply", "--approve-update", plan["approval"],
                            "--bundle", str(self.bundle), ok=False)
        self.assertIn("签名校验失败", error)
        self.assertNotIn("sync", self.operations())
        self.assertNotIn("deploy-app", self.operations())
        self.assertFalse(list((self.workspace / ".r4/platform").rglob("*.zip")))
        self.assertEqual(self.snapshot(), self.before)

    def test_platform_only_verifies_and_syncs_without_installing_app(self):
        self.set_device(OLD)
        self.signed_release()
        self.configure()
        command = [
            sys.executable, str(KIT / "tools/deploy-app.py"), "--workspace", str(self.workspace),
            "--target", "fixture", "--adapter", str(self.adapter), "--platform-only",
            "--compat", str(self.config), "--bundle", str(self.bundle),
        ]
        plan = json.loads(self.run_cmd(*command))
        self.assertEqual(plan["status"], "update-required")
        self.assertNotIn("sync", self.operations())
        updated = json.loads(self.run_cmd(*command, "--apply", "--approve-update", plan["approval"]))
        self.assertEqual(updated["status"], "platform-synced")
        self.assertNotIn("deploy-app", self.operations())
        self.assertEqual(self.snapshot(), self.before)

    def test_launcher_delivery_requires_support_and_readback(self):
        self.set_device(NEW)
        self.configure()
        device = json.loads(self.device.read_text())
        device["launcherSupport"] = False
        self.device.write_text(json.dumps(device))
        self.assertIn("尚未安装", self.deploy("--apply", "--keep-in-launcher", ok=False))
        self.assertNotIn("deploy-app", self.operations())
        device.update(launcherSupport=True, writeRegistration=False)
        self.device.write_text(json.dumps(device))
        self.assertIn("未核实", self.deploy("--apply", "--keep-in-launcher", ok=False))
        device["writeRegistration"] = True
        self.device.write_text(json.dumps(device))
        self.assertTrue(self.deploy("--apply", "--keep-in-launcher")["launcherRegistrationVerified"])
        self.assertEqual(self.snapshot(), self.before)
