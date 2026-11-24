"""文档命令与设备工具契约一致；只用本地日志夹具，不访问 ADB。"""
import json
from pathlib import Path
import re
import subprocess
import sys
import unittest

KIT = Path(__file__).resolve().parents[1]
class RunbookTest(unittest.TestCase):
    def test_runbook_requires_approved_startup_and_explicit_adb_target(self):
        document = (KIT / "docs/run-motion-app.md").read_text()
        startup = document.split("## 4. 启动一次并按会话验收", 1)[1].split("## 5.", 1)[0]
        self.assertIn("平台团队为目标设备提供的独立启动入口", startup)
        self.assertIn("/usr/share/web-apps/<app-id>", startup)
        self.assertIn("当前启动步骤阻塞", startup)
        self.assertNotIn("linuxfb:rotation=", document)
        self.assertNotRegex(startup, r"\bexport\s")

        for path in (KIT / "docs/run-motion-app.md", KIT / "docs/reference/keys.md"):
            commands = re.findall(r"^adb (.+)$", path.read_text(), re.M)
            device_commands = [command for command in commands if command != "devices -l"]
            self.assertTrue(device_commands, path)
            for command in device_commands:
                with self.subTest(path=path.name, command=command):
                    self.assertTrue(command.startswith("-s SERIAL "))
                    self.assertNotRegex(command, r"^\S+\s+\S+\s+exec-out\b")

    def test_documented_result_reader_ignores_banner_and_other_sessions(self):
        document = (KIT / "docs/logs.md").read_text()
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
