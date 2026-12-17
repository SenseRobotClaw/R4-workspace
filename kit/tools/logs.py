"""Show the last App run or export read-only device diagnostics by session."""

import json
from pathlib import Path
import re
import subprocess
from tempfile import NamedTemporaryFile

from run_log import directory, label, log_directory, stamp
from cli_locale import tr


MAX_LOG_BYTES = 1024 * 1024
LOG_PATHS = {
    "runtime": "/tmp/web-runtime/runtime.jsonl",
    "service": "/tmp/sdk-service/service.jsonl",
}
SESSION = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,127}")
ADB_SERIAL = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}")
SSH_TARGET = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_-]*@(?:[A-Za-z0-9][A-Za-z0-9.-]*|\[[a-fA-F0-9:]+\])")
LOG_FILE = re.compile(r"\d{8}T\d{6}\.\d{6}Z-[a-f0-9]{32}\.jsonl")
TEXT_FIELDS = {"event", "level", "appId", "appVersion", "pageAppId", "runtimeVersion", "serviceVersion",
               "source", "method", "code", "sessionId", "traceId", "requestId", "phase", "status"}
NUMBER_FIELDS = {"durationMs", "sdkCallMs", "nativeCode", "capabilityRefreshMs", "line"}


def read_records(text):
    for line in text.splitlines():
        if not line.startswith("{"):
            continue
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if isinstance(entry, dict):
            yield entry


def show_recent(workspace):
    folder = log_directory(workspace, create=False)
    candidates = [path for path in folder.glob("*.jsonl")
                  if LOG_FILE.fullmatch(path.name) and path.is_file() and not path.is_symlink()]
    if not candidates:
        print(tr("暂无运行或部署日志。先运行 ./r4 dev、mock、simulate 或 deploy。", 'No run or deployment logs yet. Run ./r4 dev, mock, simulate, or deploy first.'))
        return
    path = max(candidates)
    print(path.read_text(encoding="utf-8"), end="")


def device_command(args):
    if args.serial is not None:
        if not ADB_SERIAL.fullmatch(args.serial):
            raise ValueError(tr("ADB serial 格式无效", 'Invalid ADB serial format'))
        return ["adb", "-s", args.serial, "shell"]
    if not SSH_TARGET.fullmatch(args.target):
        raise ValueError(tr("SSH 目标须为 user@host", 'The SSH target must use user@host'))
    return ["ssh", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", args.target]


def read_device(command, script):
    result = subprocess.run([*command, script], capture_output=True, text=True,
                            errors="replace", timeout=20)
    if result.returncode:
        raise ValueError(f"{command[0]} 只读请求失败（退出码 {result.returncode}）")
    return result.stdout


def read_stream(command, name):
    records = []
    unavailable = []
    for path in (LOG_PATHS[name] + ".1", LOG_PATHS[name]):
        script = (f"if [ -f '{path}' ] && [ ! -L '{path}' ]; then "
                  f"printf 'R4_LOG_OK\\n'; tail -c {MAX_LOG_BYTES} '{path}'; "
                  "else printf 'R4_LOG_UNAVAILABLE\\n'; fi")
        data = read_device(command, script)
        lines = data.splitlines()
        if "R4_LOG_OK" not in lines:
            unavailable.append(Path(path).name)
            continue
        records.extend(read_records(data))
    return records, unavailable


def diagnostic_fields(entry):
    """Select stable metadata; never export console strings, payloads or URLs."""
    selected = {}
    for field in sorted(TEXT_FIELDS):
        value = label(entry.get(field))
        if value is not None:
            selected[field] = value
    for field in sorted(NUMBER_FIELDS):
        value = entry.get(field)
        if type(value) in (int, float) and -1e12 <= value <= 1e12:
            selected[field] = value
    time = entry.get("timestamp")
    if isinstance(time, str) and re.fullmatch(r"\d{4}-\d\d-\d\dT[0-9:.+-]{5,25}Z?", time):
        selected["timestamp"] = time
    return selected


def matching_events(runtime, service, session):
    selected_runtime = [entry for entry in runtime if entry.get("sessionId") == session]
    traces = {entry["traceId"] for entry in selected_runtime if label(entry.get("traceId"))}
    selected_service = [
        entry for entry in service
        if entry.get("sessionId") == session or (
            entry.get("sessionId") in (None, "")
            and label(entry.get("traceId")) in traces
        )
    ]
    return {"runtime": list(map(diagnostic_fields, selected_runtime)),
            "service": list(map(diagnostic_fields, selected_service))}


def export_report(workspace, session, streams, unavailable):
    output = directory(directory(workspace, "output"), "diagnostics")
    with NamedTemporaryFile(dir=output, prefix=".r4-logs-", delete=False, mode="w", encoding="utf-8") as pending:
        temporary = Path(pending.name)
        try:
            json.dump({"sessionId": session, "collectedAt": stamp(), "bytesPerFile": MAX_LOG_BYTES,
                       "unavailable": unavailable, **streams}, pending, ensure_ascii=False, indent=2)
            pending.write("\n")
            pending.close()
            report = output / f"{session}-{stamp()}.json"
            temporary.replace(report)
        finally:
            temporary.unlink(missing_ok=True)
    return report


def export_device(args, workspace):
    command = device_command(args)
    session = args.session
    if not session:
        replies = list(read_records(read_device(command, "/usr/bin/web-runtime --status")))
        session = next((item["sessionId"] for item in replies if "state" in item
                        and "sessionId" in item), None)
    if not isinstance(session, str) or not SESSION.fullmatch(session):
        raise ValueError("没有有效的 Runtime 会话 ID，请指定 --session")
    runtime, runtime_missing = read_stream(command, "runtime")
    service, service_missing = read_stream(command, "service")
    streams = matching_events(runtime, service, session)
    if not any(streams.values()):
        raise ValueError("在当前及轮转日志的读取范围内未找到该会话")
    report = export_report(workspace, session, streams, runtime_missing + service_missing)
    print(f"已导出 {report}（Runtime {len(streams['runtime'])} 条，Service {len(streams['service'])} 条）")


def add_arguments(parser):
    device = parser.add_mutually_exclusive_group()
    device.add_argument("--serial", help=tr("显式指定 ADB serial", 'ADB device serial'))
    device.add_argument("--target", help=tr("显式指定 SSH 用户与主机", 'SSH user and host'))
    parser.add_argument("--session", help=tr("设备会话 ID，默认读 Runtime 当前或最后会话", 'Device session ID. Defaults to the current or last Runtime session.'))


def run(args, workspace):
    if args.serial is not None or args.target is not None:
        export_device(args, workspace)
    elif args.session is not None:
        raise ValueError(tr("--session 仅用于指定设备", '--session requires a device target'))
    else:
        show_recent(workspace)
