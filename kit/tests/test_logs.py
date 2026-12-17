"""Local CLI tests using a mock ADB transport and synthetic device logs."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


TOOLS = Path(__file__).resolve().parents[1] / "tools"
sys.path.insert(0, str(TOOLS))
from run_log import RunLog


class LogsTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.workspace = Path(temp.name)
        tools = self.workspace / "kit/tools"
        tools.mkdir(parents=True)
        for name in ("r4-app.py", "cli_locale.py", "logs.py", "run_log.py", "ipk_archive.py", "validate_app.py"):
            shutil.copyfile(TOOLS / name, tools / name)
        self.cli = tools / "r4-app.py"
        self.env = os.environ.copy()
        self.env.pop("R4_LANG", None)

    def invoke(self, *args, ok=True):
        result = subprocess.run([sys.executable, str(self.cli), "logs", *args],
                                capture_output=True, text=True, env=self.env)
        self.assertEqual(result.returncode == 0, ok, result.stderr)
        return result

    def test_default_selects_newest_run_even_if_old_run_writes_again(self):
        self.assertIn("暂无", self.invoke().stdout)
        with RunLog(self.workspace, "preview", "old-app") as older:
            with RunLog(self.workspace, "deploy", "new-app") as newer:
                newer.step("preflight")
            older.record("preview.source-changed")
        records = [json.loads(line) for line in self.invoke().stdout.splitlines()]
        self.assertEqual({line["app"] for line in records}, {"new-app"})
        self.assertEqual([line["event"] for line in records], ["started", "stage", "finished"])

    def fake_adb(self):
        adb = self.workspace / "adb"
        adb.write_text(f"#!{sys.executable}\n" + """import json
from pathlib import Path
import sys

assert sys.argv[1:4] == ["-s", "fixture", "shell"]
command = sys.argv[4]
log = Path(__file__).with_name("fake-calls.txt")
with log.open("a") as stream:
    print(command, file=stream)
print("OpenWrt test banner")
if command == "/usr/bin/web-runtime --status":
    print(json.dumps({"state": "running", "sessionId": "s-current", "permissions": ["private"]}))
else:
    assert "tail -c 1048576" in command
    files = {
        "/tmp/web-runtime/runtime.jsonl.1": [
            {"sessionId": "s-old", "event": "page.loaded", "traceId": "trace-old"}],
        "/tmp/web-runtime/runtime.jsonl": [
            {"sessionId": "s-current", "event": "sdk.ready", "traceId": "trace-selected",
             "token": "secret-value", "message": "private photo"}],
        "/tmp/sdk-service/service.jsonl": [
            {"event": "rpc.finished", "traceId": "trace-selected", "method": "device.getCapabilities",
             "durationMs": 20, "url": "private-image"},
            {"event": "rpc.finished", "sessionId": "other-session", "traceId": "trace-selected"},
            {"event": "rpc.failed", "traceId": "unmatched"},
            {"event": "rpc.finished", "sessionId": "s-old", "traceId": "trace-old"}],
    }
    path = command.split("tail -c 1048576 '", 1)[1].split("'", 1)[0]
    if path not in files:
        print("R4_LOG_UNAVAILABLE")
    else:
        print("R4_LOG_OK")
        print("partial JSON record")
        for item in files[path]:
            print(json.dumps(item))
""", encoding="utf-8")
        adb.chmod(0o755)
        self.env["PATH"] = str(self.workspace) + os.pathsep + self.env.get("PATH", "")

    def reports(self):
        return sorted((self.workspace / "output/diagnostics").glob("*.json"))

    def test_device_export_selects_session_and_matches_service_trace(self):
        self.fake_adb()
        self.invoke("--serial", "fixture")
        report, = self.reports()
        data = json.loads(report.read_bytes())
        self.assertEqual(data["sessionId"], "s-current")
        self.assertEqual([entry["event"] for entry in data["runtime"]], ["sdk.ready"])
        self.assertEqual([entry["traceId"] for entry in data["service"]], ["trace-selected"])
        self.assertEqual(data["service"][0]["durationMs"], 20)
        self.assertEqual(data["unavailable"], ["service.jsonl.1"])
        self.assertNotIn("other-session", report.read_text())
        self.assertNotIn("secret-value", report.read_text())
        self.assertNotIn("private photo", report.read_text())
        self.assertNotIn("private-image", report.read_text())

        self.invoke("--serial", "fixture", "--session", "s-old")
        history = next(item for item in self.reports() if item.name.startswith("s-old"))
        data = json.loads(history.read_bytes())
        self.assertEqual(data["runtime"][0]["event"], "page.loaded")
        self.assertEqual(data["service"][0]["traceId"], "trace-old")
        self.assertEqual((self.workspace / "fake-calls.txt").read_text()
                         .count("/usr/bin/web-runtime --status"), 1)

    def test_invalid_or_absent_session_does_not_export(self):
        self.fake_adb()
        self.assertIn("serial", self.invoke("--serial=--unsafe", ok=False).stderr)
        self.assertFalse((self.workspace / "fake-calls.txt").exists())
        error = self.invoke("--serial", "fixture", "--session", "unknown-session", ok=False)
        self.assertIn("未找到该会话", error.stderr)
        self.assertFalse(self.reports())
