#!/usr/bin/env python3
"""ADB platform-only adapter. --target is always an explicit ADB serial."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
import subprocess
import tarfile
import time

from platform_device import (AdbTransport, PlatformError, ensure_safe_to_stop,
                             runtime_status, service_scripts_status, shell_quote,
                             wait_for_sdk_socket)
from platform_release import require, sha256
from platform_tar import control_metadata, package_map, relative_name

# Firmware board identity observed with ADB product SenseRobot. Unknown boards stay unmatched.
BOARD_MODELS = {"Rockchip RV1126B-P SenseRobot Board": "SenseRobot"}
IDENTITY = ("deviceId", "model", "architecture", "bootId", "platformGeneration")


def installed_packages(transport):
    text = transport.run("opkg list-installed").stdout
    packages = {}
    for row in text.splitlines():
        parts = row.split(" - ")
        if len(parts) == 2 and re.fullmatch(r"sdk-service|web-runtime|sdk-plugin-[a-z0-9-]+", parts[0]):
            require(parts[0] not in packages, "设备平台包重复")
            packages[parts[0]] = parts[1]
    package_map([{"name": k, "version": v} for k, v in packages.items()])
    return packages


def inspect_device(transport):
    status = runtime_status(transport)
    require(status.get("available") and isinstance(status.get("running"), bool)
            and status.get("state") not in ("starting", "transitioning", "stopping"),
            "Runtime 状态不完整或正在切换: " + json.dumps({k: status.get(k) for k in ("state", "running", "outcomeUnknown")}))
    model = transport.run("cat /tmp/sysinfo/model").stdout.strip()
    require(model and len(model) <= 128, "设备型号不可用")
    model = BOARD_MODELS.get(model, model)
    architectures = transport.run("opkg print-architecture").stdout.splitlines()
    architectures = [row.split()[1] for row in architectures
                     if len(row.split()) == 3 and row.split()[0] == "arch" and row.split()[1] not in ("all", "noarch")]
    require(len(architectures) == 1, "设备架构不唯一，无法选择正式发行")
    packages = installed_packages(transport)
    boot = transport.run("cat /proc/sys/kernel/random/boot_id").stdout.strip()
    # No generation is advertised: all invocations inspect packages, including external writes.
    return {"deviceId": transport.serial, "model": model, "architecture": architectures[0],
            "bootId": boot, "platformGeneration": None,
            "state": "running" if status["running"] else "stopped",
            "busy": status.get("busy", status.get("isBusy")),
            "outcomeUnknown": status.get("outcomeUnknown", status.get("operationOutcomeUnknown")),
            "otherController": status.get("legacyControllerActive"), "packages": packages}


def guarded(device):
    require(device["state"] in ("running", "stopped")
            and all(device[k] is False for k in ("busy", "outcomeUnknown", "otherController")),
            "设备忙、状态未知或存在其他控制端")


def wait_runtime(transport, running, timeout=35):
    deadline = time.monotonic() + timeout
    while True:
        status = runtime_status(transport)
        if status.get("available") and status.get("running") is running and status.get("state") == ("running" if running else "stopped"):
            try:
                ensure_safe_to_stop(status)
            except PlatformError:
                if not running:
                    raise
                # Startup may still reconcile resources; wait read-only, never clear guards.
            else:
                return status
        require(time.monotonic() < deadline, "等待 Runtime 正常切换超时，保留现场")
        time.sleep(0.25)


def restart_verified_services(transport, manifest):
    """Reconcile opkg maintainer-script auto-starts, then validate one fresh boot."""
    packages = package_map(manifest["packages"])
    current = inspect_device(transport)
    guarded(current)
    require(current["packages"] == packages and current["model"] == manifest["model"]
            and current["architecture"] == manifest["architecture"], "服务恢复前组件或设备不匹配")
    ensure_safe_to_stop(runtime_status(transport))
    transport.run("/etc/init.d/start_web_runtime stop")
    wait_runtime(transport, False)
    transport.run("/etc/init.d/start_sdk_service stop")
    require(wait_for_sdk_socket(transport, False), "服务恢复前 Service 未停止")
    marker = "r4-platform-" + hashlib.sha256(json.dumps(manifest, sort_keys=True).encode()).hexdigest()[:16] + "-" + str(time.time_ns())
    transport.run("logger -t r4-platform " + shell_quote(marker))
    print("platform-stage: start-service", file=sys.stderr, flush=True)
    transport.run("/etc/init.d/start_sdk_service start")
    require(wait_for_sdk_socket(transport, True), "Service socket 未就绪")
    # Read current service logs only; historical plugin names are not load evidence.
    log = transport.run("logread | tail -n 500").stdout
    require(marker in log, "本次 Service 启动日志边界不可用")
    log = log.rsplit(marker, 1)[1]
    require(all(re.search(r'SDK plugin loaded:\s*"?' + re.escape(item["name"].removeprefix("sdk-plugin-"))
                          + r'"?(?:\s|$)', log)
                for item in manifest["packages"] if item["name"].startswith("sdk-plugin-")),
            "缺少插件加载证据，请检查本次 Service 日志")
    print("platform-stage: start-runtime", file=sys.stderr, flush=True)
    transport.run("/etc/init.d/start_web_runtime start")
    wait_runtime(transport, True, timeout=60)
    after = inspect_device(transport)
    guarded(after)
    require([after[k] for k in IDENTITY[:3]] == [current[k] for k in IDENTITY[:3]]
            and after["packages"] == packages, "安装后设备或版本复核失败")
    return after


def sync(transport, args):
    manifest = json.loads(args.manifest.read_bytes())
    packages = package_map(manifest["packages"])
    expected = json.loads(args.expected)
    print("platform-stage: inspect-before", file=sys.stderr, flush=True)
    before = inspect_device(transport)
    guarded(before)
    require(expected["identity"] == [before[k] for k in IDENTITY] and expected["packages"] == before["packages"],
            "写入前设备身份或版本已变化")
    require(manifest["model"] == before["model"] and manifest["architecture"] == before["architecture"],
            "发行型号或架构不匹配")
    require(all(service_scripts_status(transport).values()), "设备缺少正式服务控制脚本")
    require(set(before["packages"]) <= set(packages), "目标发行需要移除现有平台包，未提供受控迁移路径")
    for name, version in before["packages"].items():
        comparison = transport.run("opkg compare-versions " + shell_quote(version) + " '>' " + shell_quote(packages[name]), check=False)
        require(comparison.returncode in (0, 1), "无法确定平台包版本顺序")
        require(comparison.returncode == 1 or (getattr(args, "maintenance", False)
                and getattr(args, "allow_downgrade", False)), "拒绝未经明确授权的降级")
    remote = "/tmp/r4-platform-" + hashlib.sha256(args.manifest.read_bytes()).hexdigest()[:20]
    transport.run("mkdir -p " + shell_quote(remote))
    files = []
    for item in sorted(manifest["packages"], key=lambda p: (0 if p["name"] == "sdk-service" else
                                                           2 if p["name"] == "web-runtime" else 1, p["name"])):
        local = args.packages_dir / relative_name(item["file"])
        require(local.is_file() and not local.is_symlink() and sha256(local) == item["sha256"], "安装包摘要不匹配")
        metadata = control_metadata(local)
        require(metadata["Package"] == item["name"] and metadata["Version"] == item["version"]
                and metadata["Architecture"] == before["architecture"], "IPK control 与计划不匹配")
        target = remote + "/" + local.name
        transport.push(local, target)
        require(transport.run("sha256sum " + shell_quote(target)).stdout.split()[0] == item["sha256"],
                "上传包摘要不匹配")
        files.append(target)
    arguments = " ".join(shell_quote(path) for path in files)
    install = "opkg " + ("--force-downgrade " if getattr(args, "allow_downgrade", False) else "")
    print("platform-stage: dependency-precheck", file=sys.stderr, flush=True)
    transport.run(install + "--noaction install " + arguments)
    print("platform-stage: inspect-after-precheck", file=sys.stderr, flush=True)
    latest = inspect_device(transport)
    guarded(latest)
    require(latest == before, "安装预检期间设备状态已变化")
    ensure_safe_to_stop(runtime_status(transport))
    print("platform-stage: stop-runtime", file=sys.stderr, flush=True)
    transport.run("/etc/init.d/start_web_runtime stop")
    wait_runtime(transport, False)
    print("platform-stage: stop-service", file=sys.stderr, flush=True)
    transport.run("/etc/init.d/start_sdk_service stop")
    require(wait_for_sdk_socket(transport, False), "Service 未停止")
    # One installation attempt. Failure leaves diagnostics and never resumes dependent work.
    print("platform-stage: install-packages", file=sys.stderr, flush=True)
    transport.run(install + "install " + arguments)
    require(installed_packages(transport) == packages, "安装后组件版本不匹配，保留停止状态")
    require(all(service_scripts_status(transport).values()), "安装后服务脚本缺失")
    restart_verified_services(transport, manifest)
    # Cleanup only after success. Keep uploads after failure for diagnosis.
    transport.run("rm -f " + arguments)
    print(json.dumps({"status": "platform-synced", "release": manifest["release"]}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("preflight", "inspect", "sync"))
    parser.add_argument("--target", required=True, help="explicit ADB serial")
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--packages-dir", type=Path)
    parser.add_argument("--expected")
    parser.add_argument("--maintenance", action="store_true")
    parser.add_argument("--allow-downgrade", action="store_true")
    args = parser.parse_args()
    if args.allow_downgrade and not args.maintenance:
        parser.error("--allow-downgrade requires --maintenance")
    if args.operation == "sync" and not all((args.manifest, args.packages_dir, args.expected)):
        parser.error("sync requires --manifest, --packages-dir and --expected")
    try:
        transport = AdbTransport(args.target)
        if args.operation == "sync":
            sync(transport, args)
        else:
            device = inspect_device(transport)
            if args.operation == "preflight":
                del device["packages"]
            print(json.dumps(device))
    except (OSError, ValueError, KeyError, TypeError, tarfile.TarError, subprocess.SubprocessError, PlatformError) as error:
        print(str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
