"""Plan or apply App deployment, fetching a platform release only when needed."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile
from contextlib import ExitStack
from tempfile import NamedTemporaryFile, TemporaryDirectory
import time
from zipfile import BadZipFile

from platform_release import fetch_release, json_object, require, safe_directory, sha256, token, verify_release
from run_log import RunLog, label
from platform_tar import local_release
from cli_locale import tr


KIT = Path(__file__).resolve().parents[1]
CACHE_SECONDS = 24 * 60 * 60
PLATFORM_COMPONENT = re.compile(r"(?:web-runtime|sdk-service|sdk-plugin-[a-z0-9-]+)")


def backend(args, operation, *extra):
    args.run_log.step(operation)
    result = subprocess.run(
        [str(args.adapter), operation, "--target", args.target, *map(str, extra)],
        capture_output=True, text=True, timeout=600,
    )
    if result.returncode:
        diagnostic_dir = safe_directory(args.workspace / ".r4", "diagnostics")
        diagnostic = diagnostic_dir / (args.run_log.run_id + "-adapter.json")
        diagnostic.write_text(json.dumps({"operation": operation, "exitCode": result.returncode,
                                         "stdout": result.stdout[-30000:], "stderr": result.stderr[-30000:]},
                                        ensure_ascii=False, indent=2))
        args.run_log.record("adapter.failed", stage=operation, exitCode=result.returncode)
    require(result.returncode == 0, f"{operation} 失败，停止后续操作。{result.stderr.strip()} 诊断见 .r4/diagnostics/")
    args.run_log.record("adapter.completed", stage=operation)
    return json_object(result.stdout) if operation in ("preflight", "inspect", "launcher-support", "launcher-status") else None


def safe_device(device):
    for key in ("deviceId", "architecture"):
        token(device.get(key))
    model = device.get("model")
    require(isinstance(model, str) and 0 < len(model) <= 128 and model == model.strip()
            and not any(ord(c) < 32 for c in model), "设备型号无效")
    require(device.get("state") in ("running", "stopped") and
            all(device.get(key) is False for key in ("busy", "outcomeUnknown", "otherController")),
            "设备忙、状态未知或存在其他控制端: " + json.dumps(
                {key: device.get(key) for key in ("state", "busy", "outcomeUnknown", "otherController")}))


def device_identity(device):
    return [device.get(key) for key in
            ("deviceId", "model", "architecture", "bootId", "platformGeneration")]


def package_versions(packages):
    require(isinstance(packages, dict) and {"sdk-service", "web-runtime"} <= packages.keys(),
            "设备平台组件信息不完整")
    for name, version in packages.items():
        require(PLATFORM_COMPONENT.fullmatch(name) is not None, "组件名超出平台范围")
        token(version)
    return packages


def device_packages(args, device, cache):
    """Reuse daily inspection only with a matching boot and package generation."""
    identity = device_identity(device)
    reusable = all(isinstance(part, str) and part for part in identity)
    cache_key = hashlib.sha256(json.dumps([args.target, device["deviceId"]]).encode()).hexdigest()
    path = cache / (cache_key + ".json")
    now = int(time.time())
    if reusable and not args.refresh and not path.is_symlink() and path.is_file():
        try:
            old = json_object(path.read_bytes())
            if old["identity"] == identity and 0 <= now - old["checkedAt"] < CACHE_SECONDS:
                return package_versions(old["packages"])
        except (ValueError, OSError, KeyError, TypeError):
            pass
    full = backend(args, "inspect")
    safe_device(full)
    require(device_identity(full) == identity, "设备在读取期间发生变化，请重新检查")
    packages = package_versions(full["packages"])
    if reusable:
        with NamedTemporaryFile(dir=cache, prefix=".device-", delete=False, mode="w", encoding="utf-8") as pending:
            temp = Path(pending.name)
            try:
                json.dump({"identity": identity, "checkedAt": now, "packages": packages}, pending)
                pending.close()
                temp.replace(path)
            finally:
                temp.unlink(missing_ok=True)
    return packages


def read_profile(config_path, device):
    config = json_object(config_path.read_bytes())
    lock = json_object((KIT / "platform.lock.json").read_bytes())
    require(config.get("schemaVersion") == 1
            and config.get("sdkContractVersion") == lock["contract"]["version"],
            "设备兼容配置与当前 SDK 契约不一致")
    profiles = [item for item in config["profiles"]
                if (item["model"], item["architecture"]) == (device["model"], device["architecture"])]
    require(len(profiles) == 1, "没有该设备型号和架构的已批准兼容配置")
    return {**profiles[0], "sdkContractVersion": config["sdkContractVersion"]}


def decision(profile, packages, selected=None, maintenance=False):
    for candidate in profile["compatible"]:
        if package_versions(candidate["packages"]) == packages and (selected is None or candidate["id"] == selected):
            return "ready", candidate
    release = profile.get("update")
    require(release and (maintenance or any(package_versions(item) == packages for item in release["upgradeFrom"])),
            "当前设备版本无已批准的更新路径")
    require(any(item["id"] == release["id"] and item["packages"] == release["packages"]
                for item in profile["compatible"]), "目标平台版本未列入已验证的兼容配置")
    return "update-required", release


def print_result(data):
    print(json.dumps(data, ensure_ascii=False, indent=2))


def run(args):
    require(args.workspace.is_dir(), "工作区目录不存在")
    apps = (args.workspace / "apps").resolve()
    require(not args.adapter.is_relative_to(apps) and not args.compat.resolve().is_relative_to(apps),
            "设备适配器和兼容清单须由工作区或平台维护方提供")
    if not args.platform_only:
        require(args.app.suffix == ".ipk" and sha256(args.app) == args.sha256, "App IPK 摘要不匹配")
    device = backend(args, "preflight")
    safe_device(device)
    args.run_log.step("resolve-platform")
    profile = read_profile(args.compat, device)
    state_dir = args.workspace / ".r4"
    require(not state_dir.is_symlink(), "工作区 .r4 不能是符号链接")
    state_dir.mkdir(exist_ok=True)
    cache = safe_directory(state_dir, "device-checks")
    packages = device_packages(args, device, cache)
    args.run_log.step("decide-platform")
    status, release = decision(profile, packages, args.release, args.maintenance)
    args.run_log.record("deployment.plan", status=status, release=label(release["id"]))
    plan = {"status": status, "target": args.target, "identity": device_identity(device),
            "operation": "platform" if args.platform_only else "deploy",
            "appSha256": args.sha256, "keepInLauncher": args.keep_in_launcher,
            "runtimeState": device["state"], "current": packages, "release": release["id"],
            "plannedPackages": release["packages"]}
    if args.maintenance:
        plan["maintenance"] = True
        plan["allowDowngrade"] = args.allow_downgrade
        plan["sourceCertified"] = any(item == packages for item in profile["update"]["upgradeFrom"])
    if status == "update-required":
        plan["releaseSha256"] = release["sha256"]
        plan["approval"] = hashlib.sha256(json.dumps(plan, sort_keys=True).encode()).hexdigest()
    if not args.apply or status == "update-required" and not args.approve_update:
        print_result(plan)
        return
    if args.keep_in_launcher:
        support = backend(args, "launcher-support")
        require(support.get("deviceId") == device["deviceId"] and support.get("persistentRegistration") is True,
                "目标设备没有可用的持久登记入口，尚未安装 App")
    if status == "update-required":
        require(args.approve_update == plan["approval"], "设备、操作范围、App 或目标发行已变化，须重新确认")
        device = sync_platform(args, profile, release, device, packages, state_dir)
    if args.platform_only:
        print_result({**plan, "status": "platform-synced" if status == "update-required" else "ready",
                      "platformUpdated": status == "update-required"})
        return
    require(sha256(args.app) == args.sha256, "App IPK 在部署前已变化")
    launcher_options = ("--keep-in-launcher",) if args.keep_in_launcher else ()
    backend(args, "deploy-app", "--app-ipk", args.app, "--sha256", args.sha256,
            "--expected", expected_state(device, release["packages"]), *launcher_options)
    if args.keep_in_launcher:
        verify_launcher(args)
    args.run_log.record("deployment.completed", platformUpdated=status == "update-required")
    print_result({**plan, "status": "deployed", "platformUpdated": status == "update-required",
                  "launcherRegistrationVerified": args.keep_in_launcher})


def verify_launcher(args):
    """Read back a persistent, visible registration from the approved adapter."""
    receipt = backend(args, "launcher-status", "--sha256", args.sha256)
    require(receipt.get("appSha256") == args.sha256 and receipt.get("registered") is True
            and receipt.get("visible") is True and receipt.get("persistent") is True,
            "App 已安装，但未核实 Launcher 持久登记。请保留回执并交平台维护者处理")
    args.run_log.record("launcher.registration.verified")


def expected_state(device, packages):
    return json.dumps({"identity": device_identity(device), "packages": packages}, sort_keys=True)


def sync_platform(args, profile, release, device, packages, state_dir):
    if args.release:
        require(sha256(args.bundle) == release["sha256"], "本地发行包在计划后发生变化")
        latest = backend(args, "inspect")
        safe_device(latest)
        require(device_identity(latest) == device_identity(device) and latest["packages"] == packages,
                "设备在验证期间已变化，须重新确认")
        backend(args, "sync", "--manifest", args.local_stage / "bundle-manifest.json",
                "--packages-dir", args.local_stage, "--expected", expected_state(latest, packages),
                *(("--maintenance",) if args.maintenance else ()),
                *(("--allow-downgrade",) if args.allow_downgrade else ()))
        updated = backend(args, "inspect")
        safe_device(updated)
        require(device_identity(updated)[:3] == device_identity(device)[:3]
                and package_versions(updated["packages"]) == release["packages"],
                "平台更新后的设备身份或组件版本与计划不一致")
        return updated
    args.run_log.step("verify-platform-release")
    platform_cache = safe_directory(state_dir, "platform")
    with TemporaryDirectory(prefix=".verify-", dir=platform_cache) as temporary:
        temporary = Path(temporary)
        bundle, cache_entry = fetch_release(platform_cache, temporary, release, args.bundle, args.workspace)
        stage = temporary / "packages"
        stage.mkdir()
        manifest = verify_release(bundle, stage, profile, release, args.compat)
        if bundle != cache_entry:
            bundle.replace(cache_entry)
        latest = backend(args, "inspect")
        safe_device(latest)
        require(device_identity(latest) == device_identity(device)
                and latest["packages"] == packages, "设备在下载期间已变化，须重新确认")
        backend(args, "sync", "--manifest", manifest, "--packages-dir", stage,
                "--expected", expected_state(latest, packages))
    updated = backend(args, "inspect")
    safe_device(updated)
    require(device_identity(updated)[:3] == device_identity(device)[:3]
            and package_versions(updated["packages"]) == release["packages"],
            "平台更新后的设备身份或组件版本与计划不一致")
    return updated


def main():
    parser = argparse.ArgumentParser(description=tr(__doc__, 'Inspect the platform or deploy an App through an approved adapter.'))
    parser.add_argument("--workspace", required=True, type=lambda p: Path(p).resolve())
    parser.add_argument("--target", required=True)
    parser.add_argument("--adapter", required=True, type=lambda p: Path(p).resolve())
    parser.add_argument("--app", type=lambda p: Path(p).resolve())
    parser.add_argument("--sha256")
    parser.add_argument("--platform-only", action="store_true", help=tr("只检查或更新机器人平台", 'Only inspect or update the robot platform'))
    parser.add_argument("--keep-in-launcher", action="store_true", help=tr("安装后验证 Launcher 持久登记", 'Verify persistent Launcher registration after installation'))
    parser.add_argument("--compat", type=Path, default=KIT / "platform-compat.json")
    parser.add_argument("--bundle", type=Path, help=tr("从本地读取旧版签名 ZIP；tar.gz 使用 --release", 'Read a legacy local signed ZIP. Use --release for tar.gz.'))
    parser.add_argument("--release", help=tr("从 packages/releases 选择本地 tar.gz 发行版本", 'Select a local tar.gz release from packages/releases'))
    parser.add_argument("--trust", type=Path, help=tr("维护者交付的 allowed_signers，默认 kit/signing/allowed_signers", 'Maintainer-supplied allowed_signers. Defaults to kit/signing/allowed_signers.'))
    parser.add_argument("--maintenance", action="store_true", help=tr("显式授权的单次平台维护，允许未认证来源；计划绑定实际组件", 'Explicitly authorized maintenance for this run. The plan binds the actual components.'))
    parser.add_argument("--allow-downgrade", action="store_true", help=tr("与 --maintenance 一起确认组件降级；仍验证签名及依赖", 'Authorize component downgrades with --maintenance. Signatures and dependencies are still verified.'))
    parser.add_argument("--refresh", action="store_true", help=tr("跳过当日平台检查缓存", 'Refresh the cached platform check'))
    parser.add_argument("--apply", action="store_true", help=tr("执行已授权的 App 部署", 'Apply the authorized App deployment'))
    parser.add_argument("--approve-update", help=tr("用户确认的平台更新计划标识", 'Identifier of the platform update plan approved by the user'))
    args = parser.parse_args()
    if args.maintenance and (not args.platform_only or not args.release):
        parser.error(tr("--maintenance 仅支持 --platform-only 和本地 --release", "--maintenance requires --platform-only and a local --release"))
    if args.allow_downgrade and not args.maintenance:
        parser.error(tr("--allow-downgrade 需要 --maintenance", "--allow-downgrade requires --maintenance"))
    if args.release and args.bundle:
        parser.error(tr("--release 与 --bundle 不能同时指定", "Choose either --release or --bundle"))
    if args.trust and not args.release:
        parser.error(tr("--trust 仅用于本地 --release", "--trust requires a local --release"))
    if args.platform_only:
        if args.app is not None or args.sha256 is not None or args.keep_in_launcher:
            parser.error(tr("平台操作不接受 App 或 Launcher 参数", "Platform operations do not accept App or Launcher options"))
    elif args.app is None or not args.sha256:
        parser.error(tr("App 部署需要 --app 和 --sha256", "App deployment requires --app and --sha256"))
    try:
        operation = "platform" if args.platform_only else "deploy"
        with ExitStack() as stack:
            run_log = stack.enter_context(RunLog(args.workspace, operation, args.app.stem if args.app else "device"))
            args.run_log = run_log
            run_log.step("verify-app")
            if args.release:
                run_log.step("verify-local-release")
                parent = safe_directory(args.workspace / ".r4", "platform")
                temporary = stack.enter_context(TemporaryDirectory(prefix=".verify-", dir=parent))
                args.local_stage = Path(temporary)
                args.bundle, config, bundle = local_release(args.workspace, args.release, args.local_stage, args.trust)
                require(config["sdkContractVersion"] == json_object((KIT / "platform.lock.json").read_bytes())["contract"]["version"],
                        "本地发行与当前 SDK 契约不兼容，请更新匹配的工作区或选择兼容发行")
                args.compat = args.local_stage / "resolved-compat.json"
                args.compat.write_text(json.dumps(config))
            run(args)
    except (OSError, KeyError, TypeError, ValueError, BadZipFile, tarfile.TarError, subprocess.SubprocessError) as error:
        print(str(error), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
