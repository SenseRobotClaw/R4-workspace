"""Verify the deployment sequence and session gates without a connected robot."""

from contextlib import redirect_stdout
import io
from itertools import count
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch


sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from ipk_archive import write_package
from verify_device import RESULT_PREFIX, RuntimeStatusPending, state_from, task_result, verify, wait_until


class DeviceFixture:
    def __init__(self, console, result_state="blocked", preflight_failure=False):
        self.console = console
        self.active = "launcher"
        self.calls = []
        self.result_state = result_state
        self.preflight_failure = preflight_failure
        self.version = None
        self.permissions = ["device.read"]

    def state(self):
        app_id = "example" if self.active in ("app", "app-stopped") else "web-launch"
        session = "example-session" if app_id == "example" else "launcher-session"
        stopped = self.active.endswith("stopped")
        return {"state": "stopped" if stopped else "running", "appId": app_id,
                "activeAppId": app_id, "appVersion": self.version, "sessionId": session,
                "sdkBackend": "local", "permissions": self.permissions if app_id == "example" else ["device.read"], "display": {"rotation": 90}, "legacyControllers": [],
                "busy": False, "outcomeUnknown": False,
                "resources": {"valid": True, "executing": [],
                              "summary": {"operationCount": 0, "canDeploy": stopped}}}

    def shell(self, command, *, input_text=None):
        if "--status" in command:
            state = json.dumps(self.state())
            if "tail" in command:
                entries = [{"event": "web.console", "message": RESULT_PREFIX + '{"state":"verified"}',
                            "sessionId": "yesterday"}]
                if self.result_state is not None:
                    entries.append({"event": "web.console", "sessionId": self.state()["sessionId"],
                                    "message": RESULT_PREFIX + json.dumps({
                                        "state": self.result_state, "code": "GRID_TRANSFER_UNAVAILABLE",
                                        "timingsMs": {"capture": 15, "pages": 25}})})
                return "Banner\n" + state + "\n" + "\n".join(map(json.dumps, entries))
            return state
        self.calls.append(command)
        if "pidof" in command:
            return ""
        if "sha256sum -c" in command:
            assert input_text is None and "printf %s" in command and "app.json" in command
            return ""
        if "sha256sum" in command:
            return command.split("-")[-1].removesuffix(".ipk") + " fixture"
        if "opkg status" in command:
            return f"Version: {self.version}\nStatus: install user installed\n" if self.version else ""
        if "opkg --noaction" in command:
            if self.preflight_failure:
                raise ValueError("mock missing dependency")
            return ""
        if "opkg install" in command:
            self.version = "0.1.3"
        if "/etc/init.d/start_web_runtime stop" in command:
            self.active = "launcher-stopped"
        elif "/etc/init.d/start_web_runtime start" in command:
            self.active = "launcher"
        elif "--stop" in command:
            assert '"event": "task.result"' in self.console.getvalue()
            self.active = "app-stopped"
        elif "start-stop-daemon" in command:
            self.active = "app"
        return ""

    def push(self, source, destination):
        self.calls.append("push")


class VerifyDeviceTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.workspace = Path(temp.name)
        self.console = io.StringIO()
        self.manifest = {"id": "example", "version": "0.1.3", "permissions": ["device.read"]}
        self.package, self.digest = self.make_package(self.manifest)

    def make_package(self, manifest):
        return write_package(self.workspace / "output", manifest,
                             {"app.json": json.dumps(manifest).encode()}, "all", [], force=True)

    def run_fixture(self, fixture):
        with redirect_stdout(self.console), patch("verify_device.report", return_value=Path("report.json")):
            verify(self.workspace, fixture, self.package, self.digest, 1)

    def test_install_wait_for_new_result_and_restore_without_sleep(self):
        fixture = DeviceFixture(self.console)
        with patch("verify_device.time.sleep") as sleep:
            self.run_fixture(fixture)
        sleep.assert_not_called()
        self.assertEqual(fixture.active, "launcher")
        self.assertIn('"state": "blocked"', self.console.getvalue())
        self.assertNotIn('"state": "verified"', self.console.getvalue())
        self.assertIn('"launcherRestored": true', self.console.getvalue())
        self.assertLess(fixture.calls.index("push"),
                        next(i for i, call in enumerate(fixture.calls) if "start-stop-daemon" in call))
        startup, = (call for call in fixture.calls if "start-stop-daemon" in call)
        self.assertIn("--app-dir /usr/share/web-apps/example", startup)
        self.assertIn("linuxfb:rotation=90", startup)
        self.assertIn("rotate=90:inverty:invertx", startup)

    def test_same_version_checks_installed_hashes_and_skips_upload(self):
        fixture = DeviceFixture(self.console)
        fixture.version = "0.1.3"
        self.run_fixture(fixture)
        self.assertTrue(any("sha256sum -c" in call for call in fixture.calls))
        self.assertNotIn("push", fixture.calls)

    def test_unknown_result_preserves_app_session(self):
        fixture = DeviceFixture(self.console, "unknown")
        with self.assertRaisesRegex(ValueError, "结果未知"):
            self.run_fixture(fixture)
        self.assertEqual(fixture.active, "app")
        self.assertFalse(any("start_web_runtime start" in call for call in fixture.calls))

    def test_stale_only_result_times_out_without_restore(self):
        fixture = DeviceFixture(self.console, None)
        with (self.assertRaisesRegex(ValueError, "等待超时"),
              patch("verify_device.time.monotonic", side_effect=count())):
            self.run_fixture(fixture)
        self.assertEqual(fixture.active, "app")
        self.assertNotIn('"event": "task.result"', self.console.getvalue())

    def test_audio_play_permission_allows_verification(self):
        permissions = ["input.keys", "audio.play", "device.read"]
        self.package, self.digest = self.make_package({**self.manifest, "permissions": permissions})
        fixture = DeviceFixture(self.console)
        fixture.permissions = permissions
        self.run_fixture(fixture)
        self.assertEqual(fixture.active, "launcher")
        self.assertIn("push", fixture.calls)
        self.assertIn('"event": "task.result"', self.console.getvalue())

    def test_motion_permission_rejected_before_device_commands(self):
        self.package, self.digest = self.make_package({**self.manifest, "permissions": ["arm.motion"]})
        fixture = DeviceFixture(self.console)
        with self.assertRaisesRegex(ValueError, r"arm\.motion"):
            self.run_fixture(fixture)
        self.assertFalse(fixture.calls)

    def test_task_result_drops_unapproved_fields_and_malformed_payloads(self):
        self.assertIsNone(task_result({"event": "web.console", "message": RESULT_PREFIX + "{}"}))
        result = task_result({"event": "web.console", "message": RESULT_PREFIX +
                             '{"state":"blocked","timingsMs":{"capture":19,"token":100},"secret":"x"}'})
        self.assertEqual(result["timingsMs"], {"capture": 19})
        self.assertNotIn("secret", result)

    def test_wait_checks_immediately(self):
        with patch("verify_device.time.sleep") as sleep:
            self.assertEqual(wait_until(lambda: "ready", 0.1, "ready"), "ready")
        sleep.assert_not_called()


    def test_wait_retries_only_incomplete_status(self):
        pending = iter(["{}", '{"state":"running","busy":false,"outcomeUnknown":false}'])
        with patch("verify_device.time.sleep") as sleep:
            result = wait_until(lambda: state_from(next(pending)), 1, "Runtime 启动")
        self.assertEqual(result["state"], "running")
        sleep.assert_called_once()

    def test_pending_status_is_bounded_and_other_failures_are_immediate(self):
        from itertools import count
        with (patch("verify_device.time.monotonic", side_effect=count()),
              self.assertRaisesRegex(ValueError, "等待超时")):
            wait_until(lambda: state_from("{}"), 1, "Runtime 启动")
        with patch("verify_device.time.sleep") as sleep:
            with self.assertRaisesRegex(ValueError, "transport failed"):
                wait_until(lambda: (_ for _ in ()).throw(ValueError("transport failed")), 1, "读取")
        sleep.assert_not_called()
