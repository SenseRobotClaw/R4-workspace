#!/usr/bin/env python3
"""从任意目录创建、预览、校验和打包离线 R4 静态 App。"""
import argparse
from functools import partial
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import tempfile

from ipk_archive import write_package
import validate_app

KIT = Path(__file__).resolve().parents[1]
ARCHITECTURE = "arm_cortex-a53_neon-fp-armv8"
ASSETS = {"sdk.js": "sdk/sdk.js", "app-lifecycle.js": "framework/app-lifecycle.js",
          "board-task.js": "framework/board-task.js"}
STATIC_SUFFIXES = {".html", ".css", ".js", ".json", ".png", ".jpg", ".jpeg", ".webp",
                   ".woff", ".woff2", ".ttf", ".wav", ".mp3", ".svg", ".gif"}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def verify_snapshot():
    """核对套件中离线快照的摘要。正式签名验证由平台发行流程承担。"""
    expected = read_json(KIT / "sdk/snapshot.json")["sha256"]
    required = {"sdk/sdk.js", "sdk/sdk-generated.d.ts", "sdk/capabilities.json",
                "platform.lock.json", "framework/app-lifecycle.js", "framework/app-lifecycle.d.ts"}
    if set(expected) != required:
        raise ValueError("SDK 快照清单不完整")
    for path, digest in expected.items():
        if hashlib.sha256((KIT / path).read_bytes()).hexdigest() != digest:
            raise ValueError(f"SDK 快照摘要不一致: {path}")


def create(destination, example, template):
    """从固定模板复制到新目录，以目录名作为 App ID。"""
    if not validate_app.APP_ID.fullmatch(destination.name):
        raise ValueError("项目目录名必须是合法 App ID")
    if example and template != "js":
        raise ValueError("移棋示例使用 JS 模板")
    if example:
        manifest_source = "examples/move-and-verify"
    elif template == "ts-vite":
        manifest_source = "templates/ts-vite-app/web-app-vite-template"
    else:
        manifest_source = "templates/static-app/web-app-template"
    shutil.copytree(KIT / manifest_source, destination)
    manifest = destination / "app.json"
    app = read_json(manifest)
    app["id"] = destination.name
    manifest.write_text(json.dumps(app, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    if template == "ts-vite":
        for name in ("sdk.js", "app-lifecycle.js"):
            shutil.copyfile(KIT / ASSETS[name], destination / "public" / name)
        types = destination / "src/generated"
        types.mkdir()
        for source in (KIT / "sdk/sdk-generated.d.ts", KIT / "framework/app-lifecycle.d.ts"):
            shutil.copyfile(source, types / source.name)
    print(destination.resolve())


def revision(version):
    match = isinstance(version, str) and re.fullmatch(r"(\d+)\.(\d+)\.(\d+)-r(\d+)", version)
    if not match:
        raise ValueError(f"无效平台版本: {version}")
    return tuple(map(int, match.groups()))


def dependencies(spec, app):
    """只使用锁定的实现映射解析 Runtime、Service 和插件依赖。"""
    platform = read_json(KIT / "platform.lock.json")["implementation"]
    runtime = max((spec["runtimeMinimum"], platform["runtimeMinimum"]), key=revision)
    if revision(runtime) > revision(platform["runtimeVersion"]) or tuple(
            map(int, app["minRuntimeVersion"].split("."))) > revision(runtime)[:3]:
        raise ValueError("Runtime 最低版本与平台锁不兼容")
    result = [f"web-runtime (>= {runtime})"]
    if not isinstance(spec["plugins"], dict):
        raise ValueError("插件依赖必须是对象")
    for plugin, minimum in sorted(spec["plugins"].items()):
        binding = platform["plugins"].get(plugin)
        if not binding or revision(minimum) > revision(binding["packageVersion"]):
            raise ValueError(f"锁定平台缺少兼容插件: {plugin} {minimum}")
        result.append(f"{binding['package']} (>= {minimum})")
    service = spec.get("serviceMinimum")
    if service:
        if revision(service) > revision(platform["serviceVersion"]):
            raise ValueError("Service 最低版本高于锁定版本")
        result.append(f"sdk-service (>= {service})")
    return result


def stage_file(source, stage, name):
    """只复制静态清单列出的文件，拒绝指向项目之外的文件。"""
    if not isinstance(name, str) or not validate_app.portable_path(name):
        raise ValueError(f"无效运行文件路径: {name!r}")
    relative = PurePosixPath(name)
    if relative.suffix.lower() not in STATIC_SUFFIXES or name == "app-package.json":
        raise ValueError(f"不支持的静态运行文件: {name}")
    actual = KIT / ASSETS[name] if name in ASSETS else source / relative
    path = actual
    stop = KIT if name in ASSETS else source
    while path != stop:
        if path.is_symlink():
            raise ValueError(f"运行文件不可使用符号链接: {name}")
        path = path.parent
    target = stage / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(actual, target)


def build_output(source, spec):
    """定位已构建的静态目录，拒绝过期清单或旧 SDK。"""
    build = spec.get("build")
    if build is None:
        return source
    if not isinstance(build, dict) or set(build) != {"command", "output"}:
        raise ValueError("构建声明需要 command 和 output")
    command = build["command"]
    if not isinstance(command, list) or not command or not all(isinstance(arg, str) and arg for arg in command):
        raise ValueError("构建命令必须是非空字符串数组")
    output = build["output"]
    if not isinstance(output, str) or not validate_app.portable_path(output):
        raise ValueError("构建输出必须是 App 内的相对目录")
    directory = source
    for part in PurePosixPath(output).parts:
        directory = directory / part
        if directory.is_symlink():
            raise ValueError("构建输出目录不能使用符号链接")
    manifest = directory / "app.json"
    if not manifest.is_file():
        raise ValueError(f"缺少构建产物: {output}/app.json。请先在项目目录执行 npm run build")
    if manifest.is_symlink() or manifest.read_bytes() != (source / "app.json").read_bytes():
        raise ValueError("构建清单与源码不一致，请重新构建")
    for name in ("sdk.js", "app-lifecycle.js"):
        path = directory / name
        if not path.is_file() or path.is_symlink() or path.read_bytes() != (KIT / ASSETS[name]).read_bytes():
            raise ValueError(f"构建产物的 {name} 与当前套件不一致")
    return directory


def prepare(source, stage):
    """在临时目录组装生产资源，再运行 R4 静态校验器。"""
    if source.is_symlink() or (source / "app-package.json").is_symlink():
        raise ValueError("App 根和构建声明必须是真实路径")
    spec = read_json(source / "app-package.json")
    supported = {"schemaVersion", "manifest", "include", "runtimeMinimum", "plugins",
                 "serviceMinimum", "lifecycle", "sdk", "build"}
    if set(spec) - supported or spec.get("schemaVersion") != 1 or spec.get("manifest") != "app.json":
        raise ValueError("本套件要求 schema v1 项目与静态运行产物")
    if spec.get("sdk", {}) not in ({}, {"orderlyHome": False}) or spec.get("lifecycle") != "explicit":
        raise ValueError("静态模板要求显式生命周期与套件默认 SDK 配置")
    paths = spec.get("include")
    required = {"app.json", "sdk.js", "app-lifecycle.js"}
    if (not isinstance(paths, list) or not all(isinstance(name, str) for name in paths)
            or not required <= set(paths) or len(paths) != len(set(paths))):
        raise ValueError("运行文件清单缺项或包含重复文件")
    payload = build_output(source, spec)
    stage.mkdir()
    for name in paths:
        stage_file(payload, stage, name)
    app = validate_app.read_manifest(stage)
    validate_app.validate_manifest(stage, app)
    validate_app.validate_tree(stage, app["entry"])
    validate_app.validate_references(stage, app["entry"])
    html = (stage / app["entry"]).read_text(encoding="utf-8")
    if not re.search(r'<script\b[^>]*data-lifecycle="explicit"[^>]*>', html, re.I):
        raise ValueError("入口缺少显式生命周期脚本")
    return app, dependencies(spec, app)


def preview(stage, port, entry):
    """只提供完成校验的资源，同时避免预览器暴露源码目录。"""
    handler = partial(SimpleHTTPRequestHandler, directory=str(stage))
    with ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"预览地址 http://127.0.0.1:{server.server_port}/{entry}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def simulate(args):
    """可选安装 MuJoCo 后启动回环仿真。"""
    try:
        from r4_sim.launch import run
    except ModuleNotFoundError as error:
        if error.name not in {"mujoco", "numpy", "yaml"}:
            raise
        raise ValueError("请用 uv run --locked --extra simulation 启动 MuJoCo") from error
    if args.app is None:
        run(KIT, args.port, args.viewer)
        return
    with tempfile.TemporaryDirectory(prefix="r4-simulation-") as directory:
        source = args.app.absolute()
        stage = Path(directory) / source.name
        app, _ = prepare(source, stage)
        files = {path.relative_to(stage).as_posix(): path.read_bytes()
                 for path in stage.rglob("*") if path.is_file()}
        run(KIT, args.port, args.viewer, app, files)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    init = commands.add_parser("create", help="创建独立 JS 或 TypeScript + Vite 项目")
    init.add_argument("app", type=Path)
    init.add_argument("--example", choices=("move-and-verify",))
    init.add_argument("--template", choices=("js", "ts-vite"), default="js")
    for name in ("preview", "check", "package"):
        command = commands.add_parser(name)
        command.add_argument("app", type=Path, help="独立 App 目录")
        if name == "preview":
            command.add_argument("--port", type=int, default=8000)
        if name == "package":
            command.add_argument("output", type=Path)
    simulation = commands.add_parser("simulate", help="运行本机 MuJoCo 仿真")
    simulation.add_argument("app", nargs="?", type=Path, help="独立 App 目录，缺省使用取放演示")
    simulation.add_argument("--port", type=int, default=8765)
    simulation.add_argument("--viewer", action="store_true", help="同时打开 MuJoCo 3D 窗口")
    args = parser.parse_args()
    try:
        verify_snapshot()
        if args.command == "simulate":
            simulate(args)
            return
        if args.command == "create":
            create(args.app, args.example, args.template)
            return
        with tempfile.TemporaryDirectory(prefix="r4-static-") as directory:
            source = args.app.absolute()
            stage = Path(directory) / source.name
            app, depends = prepare(source, stage)
            if args.command == "preview":
                preview(stage, args.port, app["entry"])
            elif args.command == "check":
                print(f"检查通过: {app['id']} {app['version']}")
            else:
                files = {path.relative_to(stage).as_posix(): path.read_bytes()
                         for path in stage.rglob("*") if path.is_file()}
                output, digest = write_package(args.output, app, files, ARCHITECTURE, depends)
                print(f"{output.resolve()}\nSHA256: {digest}\n权限: {', '.join(app['permissions'])}")
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, validate_app.ValidationError) as error:
        parser.exit(1, f"失败: {error}\n")


if __name__ == "__main__":
    main()
