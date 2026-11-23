"""文档命令与设备工具契约一致；只用本地日志夹具，不访问 ADB。"""
import json
from pathlib import Path
import re
import subprocess
import sys
import unittest

KIT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(KIT / "tools"))
import verify_device


class RunbookTest(unittest.TestCase):
    def test_documented_startup_matches_tool_including_touch_rotation(self):
        class Device:
            def shell(self, script):
                self.script = script
        device = Device()
        verify_device.start_app(device, {"id": "motion-doc-smoke"}, 90)
        document = (KIT / "docs/run-motion-app.md").read_text()
        command = re.search(r"adb -s SERIAL shell '(export QTWEBENGINE_DISABLE_SANDBOX=1\n.*?)'", document, re.S)
        self.assertIsNotNone(command)
        actual = command.group(1).replace("ROTATION", "90").replace("APP_ID", "motion-doc-smoke")
        self.assertEqual(actual.strip(), device.script.strip())
        for path in (KIT / "docs/run-motion-app.md", KIT / "docs/reference/keys.md"):
            commands = re.findall(r"^adb -s SERIAL (.+)$", path.read_text(), re.M)
            self.assertTrue(commands)
            self.assertFalse(any(command.startswith("exec-out") for command in commands))

    def test_documented_result_reader_ignores_banner_and_other_sessions(self):
        document = (KIT / "docs/run-motion-app.md").read_text()
        code = re.search(r"\| python3 -c '(.*?)' SESSION_ID", document, re.S).group(1)
        def event(session, state):
            return json.dumps({"sessionId": session, "event": "web.console",
                               "message": "R4_TASK_RESULT " + json.dumps({"state": state})})
        text = "login banner\n{broken\n[]\n" + event("old", "verified") + "\n"
        result = subprocess.run([sys.executable, "-c", code, "current"], input=text,
                                capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("未找到本次会话终态", result.stderr)
        result = subprocess.run([sys.executable, "-c", code, "current"],
                                input=text + event("current", "unknown") + "\n",
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["state"], "unknown")
