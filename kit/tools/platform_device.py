"""Device transport/status helpers vendored from web-packages/tools/web_platform_lib.py.

Keep remote exit-status framing and fail-closed Runtime guards aligned with upstream.
No source repository or Git is needed on the deployment host or device.
"""
from __future__ import annotations
import json
import re
import subprocess
import time
from pathlib import Path
from typing import Any
ADB_REMOTE_STATUS = "__WEB_PLATFORM_REMOTE_RC__="
OPENWRT_BANNER_END = "--------------------------------------------------------"
SERVICE_SCRIPTS = ("/etc/init.d/start_web_runtime", "/etc/init.d/start_sdk_service")

class PlatformError(RuntimeError):
    pass

def parse_control(text: str) -> dict[str, str]:
    result: dict[str, str] = {}
    current = ""
    for line in text.splitlines():
        if line[:1].isspace() and current:
            result[current] += " " + line.strip()
        elif ":" in line:
            current, value = line.split(":", 1)
            current = current.strip()
            result[current] = value.strip()
    return result

class Transport:
    def run(self, command: str, check: bool = True) -> subprocess.CompletedProcess[str]:
        raise NotImplementedError

    def push(self, source: Path, destination: str) -> None:
        raise NotImplementedError

class AdbTransport(Transport):
    def __init__(self, serial: str):
        if not serial or any(ch.isspace() for ch in serial):
            raise PlatformError("an explicit valid ADB serial is required")
        self.serial = serial

    def run(self, command: str, check: bool = True) -> subprocess.CompletedProcess[str]:
        wrapped = (
            f"( {command} )\n"
            "web_platform_remote_rc=$?\n"
            f"printf '\\n{ADB_REMOTE_STATUS}%s\\n' \"$web_platform_remote_rc\""
        )
        process = subprocess.run(
            ["adb", "-s", self.serial, "shell", wrapped], text=True,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False, timeout=120,
        )
        if process.returncode == 0:
            match = re.search(
                rf"(?:\r?\n)?{re.escape(ADB_REMOTE_STATUS)}([0-9]+)\r?\n?$",
                process.stdout,
            )
            if match is None:
                raise PlatformError("ADB shell did not report the remote command status")
            process.stdout = strip_openwrt_banner(process.stdout[:match.start()])
            process.returncode = int(match.group(1))
        if check and process.returncode:
            raise PlatformError(process.stderr.strip() or process.stdout.strip() or f"device command failed: {command}")
        return process

    def push(self, source: Path, destination: str) -> None:
        process = subprocess.run(
            ["adb", "-s", self.serial, "push", str(source), destination], text=True,
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False, timeout=120,
        )
        if process.returncode:
            raise PlatformError(process.stderr.strip() or f"failed to push {source.name}")

def shell_quote(value: str) -> str:
    return "'" + value.replace("'", "'\"'\"'") + "'"

def strip_openwrt_banner(output: str) -> str:
    lines = output.splitlines(keepends=True)
    for index, line in enumerate(lines[:20]):
        if (
            line.strip() == OPENWRT_BANNER_END
            and any("OpenWrt" in candidate for candidate in lines[:index])
        ):
            return "".join(lines[index + 1:]).lstrip("\r\n")
    return output

def service_scripts_status(transport: Transport) -> dict[str, bool]:
    return {
        path: transport.run(f"test -x {shell_quote(path)}", check=False).returncode == 0
        for path in SERVICE_SCRIPTS
    }

def runtime_status(transport: Transport) -> dict[str, Any]:
    process = transport.run("/usr/bin/web-runtime --status", check=False)
    text = process.stdout.strip()
    if process.returncode != 0:
        return {"available": False, "returnCode": process.returncode, "output": text[-1000:]}
    candidates = [text] + list(reversed(text.splitlines()))
    for candidate in candidates:
        try:
            status = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if not isinstance(status, dict):
            continue
        state = status.get("state")
        if "running" not in status and state in {"running", "stopped"}:
            status["running"] = state == "running"
        if "legacyControllerActive" not in status:
            if isinstance(status.get("legacy"), bool):
                status["legacyControllerActive"] = status["legacy"]
            elif isinstance(status.get("legacyControllers"), list):
                status["legacyControllerActive"] = bool(status["legacyControllers"])
        status["available"] = True
        return status
    lowered = text.lower()
    return {
        "available": True,
        "running": "running" in lowered and "not running" not in lowered,
        "raw": text[-1000:],
    }

def _status_flag(status: dict[str, Any], *names: str) -> bool | None:
    for name in names:
        if name in status:
            value = status[name]
            if isinstance(value, bool):
                return value
    return None

def ensure_safe_to_stop(status: dict[str, Any]) -> None:
    if not status.get("available"):
        raise PlatformError("Runtime status is unavailable; refusing an unattended platform update")
    busy = _status_flag(status, "busy", "isBusy")
    unknown = _status_flag(status, "outcomeUnknown", "operationOutcomeUnknown")
    legacy = _status_flag(status, "legacyControllerActive", "legacyControlActive")
    if busy is True or unknown is True or legacy is True:
        raise PlatformError("Runtime reports busy, unknown operation outcome, or legacy control; update is unsafe")
    if status.get("running") is not False and (busy is not False or unknown is not False or legacy is not False):
        raise PlatformError("active Runtime did not explicitly report an idle, known and non-legacy state")

def wait_for_sdk_socket(transport: Transport, present: bool) -> bool:
    expected = 0 if present else 1
    for _ in range(20):
        result = transport.run("test -S /var/run/sdk-service.sock", check=False)
        if result.returncode == expected:
            return True
        time.sleep(0.25)
    return False
