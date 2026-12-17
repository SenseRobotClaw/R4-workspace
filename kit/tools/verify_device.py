"""Install an App eligible for quick device verification, obtain its task result, and restore the Launcher."""

import argparse
from contextlib import contextmanager
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import shlex
import subprocess
import tarfile
import time

from logs import ADB_SERIAL, LOG_PATHS, SESSION, export_report, matching_events, read_records, read_stream
from platform_release import sha256
from run_log import RunLog, label
from validate_app import APP_ID, APP_VERSION, portable_path
from cli_locale import tr


RUNTIME = "/usr/bin/web-runtime"
LAUNCHER = "/etc/init.d/start_web_runtime"
RESULT_PREFIX = "R4_TASK_RESULT "
END_STATES = {"verified", "missing", "blocked", "occupied", "unknown"}
VERIFY_PERMISSIONS = {"device.read", "display.read", "input.keys", "vision.observe", "audio.play"}
TIMING_KEYS = {"capabilities", "observe", "capture", "projection", "detection", "postprocess",
               "pages", "target", "total"}
MAX_IPK = 72 * 1024 * 1024


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


class AdbDevice:
    def __init__(self, serial):
        require(ADB_SERIAL.fullmatch(serial), "ADB serial 格式无效")
        self.command = ["adb", "-s", serial, "shell"]
        self.serial = serial

    def shell(self, script, *, input_text=None, timeout=30):
        result = subprocess.run(
            [*self.command, "set -e\n" + script + "\nprintf 'R4_VERIFY_OK\\n'"],
            input=input_text, capture_output=True, text=True, errors="replace", timeout=timeout,
        )
        require(result.returncode == 0 and "R4_VERIFY_OK" in result.stdout.splitlines(),
                "设备操作未确认，请检查设备状态")
        return result.stdout

    def push(self, source, remote):
        subprocess.run(["adb", "-s", self.serial, "push", str(source), remote],
                       check=True, capture_output=True, timeout=40)


def package_info(path, expected):
    """Read the exact App delivery manifest and file hashes of a workspace IPK."""
    require(path.is_file() and path.stat().st_size <= MAX_IPK and sha256(path) == expected,
            "本地 IPK 大小或 SHA-256 不匹配")
    with tarfile.open(path) as archive:
        payload = archive.extractfile("./data.tar.gz")
        require(payload is not None, "缺少 IPK 数据")
        raw = payload.read(MAX_IPK + 1)
    require(len(raw) <= MAX_IPK, "IPK 数据过大")
    with tarfile.open(fileobj=io.BytesIO(raw), mode="r:gz") as archive:
        members = [member for member in archive if not member.isdir()]
        require(members and len(members) <= 4096 and all(member.isfile() for member in members),
                "IPK 含不支持的运行资源")
        names = [PurePosixPath(member.name).parts for member in members]
        app_id = names[0][3] if len(names[0]) >= 5 else ""
        require(APP_ID.fullmatch(app_id) and all(len(name) >= 5
                and name[:4] == ("usr", "share", "web-apps", app_id)
                and portable_path("/".join(name[4:])) for name in names), "IPK 包含无效的 App 路径")
        require(sum(member.size for member in members) <= 64 * 1024 * 1024, "App 资源过大")
        files = {}
        manifest = None
        for member, name in zip(members, names):
            relative = "/".join(name[4:])
            require(relative not in files, "IPK 含重复的运行资源")
            body = archive.extractfile(member).read()
            files[relative] = hashlib.sha256(body).hexdigest()
            if relative == "app.json":
                manifest = json.loads(body)
    require(isinstance(manifest, dict) and manifest.get("id") == app_id, "App 清单身份不匹配")
    version = manifest.get("version")
    require(isinstance(version, str) and APP_VERSION.fullmatch(version), "App 版本无效")
    permissions = manifest.get("permissions")
    require(isinstance(permissions, list) and all(isinstance(item, str) for item in permissions),
            "App 权限清单无效")
    unsupported = sorted(set(permissions) - VERIFY_PERMISSIONS)
    require(not unsupported, f"快速真机验收不支持以下权限：{', '.join(unsupported)}")
    return manifest, files


class RuntimeStatusPending(ValueError):
    """Status can be temporarily absent while the Runtime control socket starts."""


def state_from(text):
    state = next((row for row in read_records(text)
                  if row.get("state") in ("starting", "transitioning", "stopping")
                  or (row.get("state") in ("running", "stopped")
                      and "busy" in row and "outcomeUnknown" in row)), None)
    if state is None:
        raise RuntimeStatusPending("设备暂未返回完整 Runtime 状态")
    return state


def no_running_work(state):
    resources = state.get("resources", {})
    summary = resources.get("summary", {})
    return (state.get("busy") is False and state.get("outcomeUnknown") is False
            and state.get("legacyControllers") == [] and resources.get("valid") is True
            and resources.get("executing") == [] and summary.get("operationCount") == 0)


def isolated_stopped(state):
    return (state["state"] == "stopped" and no_running_work(state)
            and state["resources"]["summary"].get("canDeploy") is True)


def wait_until(callback, seconds, description):
    """Check immediately and then at short intervals only while the condition is pending."""
    deadline = time.monotonic() + seconds
    while True:
        try:
            value = callback()
        except RuntimeStatusPending:
            value = None
        if value:
            return value
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ValueError(f"等待超时：{description}")
        time.sleep(min(0.2, remaining))


def installed_versions(device, app_id):
    text = device.shell(f"opkg status web-app-{app_id}")
    version = re.search(r"^Version:\s*(\S+)", text, re.MULTILINE)
    installed = re.search(r"^Status:.*\binstalled\s*$", text, re.MULTILINE)
    return version.group(1) if installed and version else None


def install(device, path, expected, manifest, files):
    app_id = manifest["id"]
    destination = f"/usr/share/web-apps/{app_id}"
    process = device.shell("pidof web-runtime || true")
    require(not any(re.fullmatch(r"\d+(?: \d+)*", line) for line in process.splitlines()),
            "仍有 Runtime 进程，暂停安装")
    if installed_versions(device, app_id) == manifest["version"]:
        checksums = "".join(f"{digest}  {name}\n" for name, digest in files.items())
        device.shell(f"cd {destination}; printf %s {shlex.quote(checksums)} | sha256sum -c - >/dev/null")
        device.shell(f"{RUNTIME} --validate {destination}")
        return "same-version-verified"
    remote = f"/tmp/r4-verify-{expected}.ipk"
    device.push(path, remote)
    checked = device.shell(f"sha256sum {remote}")
    require(any(line.startswith(expected + " ") for line in checked.splitlines()), "设备 IPK 摘要不匹配")
    device.shell(f"opkg --noaction install {remote}")
    device.shell(f"opkg install {remote}; {RUNTIME} --validate {destination}")
    require(installed_versions(device, app_id) == manifest["version"], "安装后的 App 版本不一致")
    return "installed"


def start_app(device, manifest, rotation):
    app_id = manifest["id"]
    device.shell(f"""export QTWEBENGINE_DISABLE_SANDBOX=1
export QT_QPA_PLATFORM=linuxfb:rotation={rotation}
export QT_QPA_EVDEV_TOUCHSCREEN_PARAMETERS=rotate={rotation}:inverty:invertx
export QT_QPA_FB_DRM=1 QT_QPA_PLATFORM_PLUGIN_PATH=/usr/lib/Qt/plugins
export QT_PLUGIN_PATH=/usr/lib/Qt/plugins QML2_IMPORT_PATH=/usr/lib/Qt/qml
start-stop-daemon -S -b -x {RUNTIME} -- --app-dir /usr/share/web-apps/{app_id}""")


def task_result(line):
    if line.get("event") != "web.console":
        return None
    message = line.get("message")
    if not isinstance(message, str) or not message.startswith(RESULT_PREFIX):
        return None
    try:
        raw = json.loads(message.removeprefix(RESULT_PREFIX))
    except ValueError:
        return None
    if not isinstance(raw, dict) or raw.get("state") not in END_STATES:
        return None
    result = {"state": raw["state"], "code": label(raw.get("code"))}
    timings = raw.get("timingsMs", {})
    if isinstance(timings, dict):
        result["timingsMs"] = {key: value for key, value in timings.items()
                               if key in TIMING_KEYS and type(value) is int and 0 <= value <= 300000}
    return result


def watch_result(device, manifest, old_session, timeout):
    def poll():
        log_path = LOG_PATHS["runtime"]
        text = device.shell(f"{RUNTIME} --status; if [ -f {log_path} ]; then tail -c 65536 {log_path}; fi")
        state = state_from(text)
        if state.get("outcomeUnknown") is True or state.get("legacyControllers"):
            raise ValueError("出现未知动作或其他控制端，保留现场")
        session = state.get("sessionId")
        if (not isinstance(session, str) or not SESSION.fullmatch(session)
                or session == old_session or state.get("appId") != manifest["id"]
                or state.get("appVersion") != manifest["version"] or state.get("sdkBackend") != "local"):
            return None
        permissions = state.get("permissions")
        if state.get("state") != "running":
            return None
        require(isinstance(permissions, list) and all(isinstance(item, str) for item in permissions)
                and set(permissions) <= set(manifest["permissions"]), "验收会话的实际权限与清单不一致")
        for line in read_records(text):
            if line.get("sessionId") == session:
                result = task_result(line)
                if result:
                    return state, result
        return None
    return wait_until(poll, timeout, "本次 App 会话的任务结果")


@contextmanager
def timed(log, name):
    begin = time.monotonic()
    log.step(name)
    try:
        yield
    finally:
        elapsed = round((time.monotonic() - begin) * 1000)
        log.record("verify.phase", phase=name, durationMs=elapsed)
        print(f"{name} {elapsed / 1000:.2f}s", flush=True)


def report(workspace, device, session, result):
    runtime, runtime_missing = read_stream(device.command, "runtime")
    service, service_missing = read_stream(device.command, "service")
    streams = matching_events(runtime, service, session)
    streams["taskResult"] = result
    return export_report(workspace, session, streams, runtime_missing + service_missing)


def save_diagnostics(workspace, device, session, result, log):
    try:
        with timed(log, "diagnostics"):
            path = report(workspace, device, session, result)
        print(f"诊断 {path}", flush=True)
    except (OSError, ValueError, subprocess.SubprocessError):
        log.record("diagnostics.failed")
        print("诊断导出失败，可用 ./r4 logs 按会话补采", flush=True)


def verify(workspace, device, path, expected, timeout):
    started = time.monotonic()
    with RunLog(workspace, "verify-device", path.stem) as log:
        with timed(log, "preflight"):
            manifest, files = package_info(path, expected)
            before = state_from(device.shell(f"test -x {RUNTIME}; test -x /usr/bin/sdk-service; {RUNTIME} --status"))
            rotation = before.get("display", {}).get("rotation")
            require(type(rotation) is int and rotation in (0, 90, 180, 270), "无法核对设备显示旋转")
            launcher = before["state"] == "running"
            require(isolated_stopped(before) or (launcher and no_running_work(before)
                    and before.get("appId") == "web-launch" and before.get("activeAppId") == "web-launch"),
                    "Runtime 正忙、状态未知或有其他控制端")
        if launcher:
            with timed(log, "stop-launcher"):
                device.shell(f"{RUNTIME} --stop >/dev/null; {LAUNCHER} stop")
                wait_until(lambda: isolated_stopped(state_from(device.shell(f"{RUNTIME} --status"))),
                           30, "Launcher 正常停止")
        with timed(log, "install"):
            status = install(device, path, expected, manifest, files)
            log.record("verify.install", status=status)
        with timed(log, "start-app"):
            start_app(device, manifest, rotation)
        with timed(log, "task-result"):
            state, result = watch_result(device, manifest, before.get("sessionId"), timeout)

        result["elapsedToResultMs"] = round((time.monotonic() - started) * 1000)
        log.record("task.result", **result)
        print(json.dumps({"event": "task.result", **result}, ensure_ascii=False), flush=True)
        session = state["sessionId"]
        if result["state"] == "unknown":
            save_diagnostics(workspace, device, session, result, log)
            raise ValueError("任务结果未知，保留当前会话")
        with timed(log, "restore"):
            def app_idle():
                current = state_from(device.shell(f"{RUNTIME} --status"))
                require(current.get("sessionId") == session and current.get("outcomeUnknown") is False
                        and current.get("legacyControllers") == [], "运行状态在收尾前变化，保留现场")
                return no_running_work(current)
            wait_until(app_idle, 10, "本次会话退出前空闲")
            device.shell(f"{RUNTIME} --stop")
            wait_until(lambda: isolated_stopped(state_from(device.shell(f"{RUNTIME} --status"))),
                       30, "验收 App 正常停止")
            if launcher:
                device.shell(f"{LAUNCHER} start")
                def launcher_ready():
                    status = state_from(device.shell(f"{RUNTIME} --status"))
                    return (status["state"] == "running" and status.get("appId") == "web-launch"
                            and status.get("activeAppId") == "web-launch" and no_running_work(status))
                wait_until(launcher_ready, 35, "Launcher 恢复")
        elapsed = round((time.monotonic() - started) * 1000)
        log.record("restore.completed", elapsedToRestoreMs=elapsed, launcherRestored=launcher)
        print(json.dumps({"event": "restore.completed", "elapsedToRestoreMs": elapsed,
                          "launcherRestored": launcher}), flush=True)
        save_diagnostics(workspace, device, session, result, log)
        log.record("verify.completed", durationMs=round((time.monotonic() - started) * 1000))


def main():
    parser = argparse.ArgumentParser(prog="r4 deploy --verify", description=tr(__doc__, 'Install and verify an App on a connected R4 development device.'))
    parser.add_argument("--workspace", required=True, type=Path)
    parser.add_argument("--serial", required=True)
    parser.add_argument("--app", required=True, type=Path)
    parser.add_argument("--sha256", required=True)
    parser.add_argument("--timeout", default=25, type=int, help=tr("等待 App 结果的秒数", 'Seconds to wait for the App result'))
    args = parser.parse_args()
    try:
        require(1 <= args.timeout <= 120 and re.fullmatch(r"[a-f0-9]{64}", args.sha256),
                "超时范围为 1–120 秒，SHA-256 须是 64 位小写十六进制")
        device = AdbDevice(args.serial)
        verify(args.workspace.resolve(), device, args.app.resolve(), args.sha256, args.timeout)
    except (OSError, ValueError, tarfile.TarError, subprocess.SubprocessError) as error:
        parser.exit(1, tr(f"失败：{error}\n", f"Error: {error}\n"))


if __name__ == "__main__":
    main()
