#!/usr/bin/env python3
"""从任意目录创建、预览、校验和打包离线 R4 静态 App。"""
import argparse
from contextlib import nullcontext
from functools import partial
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tempfile
from urllib.parse import quote

from cli_locale import locale, tr
from ipk_archive import write_package
import logs
from run_log import RunLog
import validate_app

KIT = Path(__file__).resolve().parents[1]
ARCHITECTURE = "arm_cortex-a53_neon-fp-armv8"
ASSETS = {"sdk.js": "sdk/sdk.js", "app-lifecycle.js": "framework/app-lifecycle.js"}
CAPABILITY_EXAMPLES = ("camera-single-frame", "speech-sample")
EXAMPLE_ALIASES = {"camera-status": "camera-single-frame"}
CONFIG = "r4.config.json"
LEGACY_CONFIG = "app-package.json"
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
        raise ValueError(tr("SDK 快照清单不完整", 'The SDK snapshot manifest is incomplete'))
    for path, digest in expected.items():
        if hashlib.sha256((KIT / path).read_bytes()).hexdigest() != digest:
            raise ValueError(tr(f"SDK 快照摘要不一致: {path}", f"SDK snapshot checksum mismatch: {path}"))


def project_config(source):
    """读取 App 构建声明，兼容已创建项目的旧文件名。"""
    candidates = [source / name for name in (CONFIG, LEGACY_CONFIG)
                  if (source / name).exists() or (source / name).is_symlink()]
    if len(candidates) != 1 or candidates[0].is_symlink():
        raise ValueError(tr(f"项目需要一份普通文件 {CONFIG}，已有项目可使用 {LEGACY_CONFIG}", f"The project must contain one regular {CONFIG} file. Existing projects may use {LEGACY_CONFIG}."))
    spec = read_json(candidates[0])
    if not isinstance(spec, dict):
        raise ValueError(tr("App 构建声明必须是 JSON 对象", 'The App build configuration must be a JSON object'))
    return spec


def sync_sdk(source):
    """从已核对的套件刷新 App 的 SDK、生命周期和 TypeScript 声明。"""
    if source.is_symlink() or not source.is_dir():
        raise ValueError(tr("App 根必须是真实目录", 'The App root must be a real directory'))
    spec = project_config(source)
    built = spec.get("build") is not None
    asset_dir = source / "public" if built else source
    bindings = [(KIT / location, asset_dir / name) for name, location in ASSETS.items()]
    if built:
        bindings.extend((path, source / "src/generated" / path.name) for path in (
            KIT / "sdk/sdk-generated.d.ts", KIT / "framework/app-lifecycle.d.ts"))
    if "app-i18n.js" in spec.get("include", []):
        bindings.append((KIT / "framework/app-i18n.js", asset_dir / "app-i18n.js"))
    if "app-shell.js" in spec.get("include", []):
        bindings.append((KIT / "framework/app-shell.js", asset_dir / "app-shell.js"))
        if built:
            bindings.append((KIT / "framework/app-shell.d.ts", source / "src/generated/app-shell.d.ts"))
    if "motion.js" in spec.get("include", []):
        bindings.append((KIT / "framework/motion.js", asset_dir / "motion.js"))
    generated = None
    if built:
        import typegen

        if (source / "package.json").is_file() and read_json(source / "package.json").get(
                "devDependencies", {}).get("@r4/sdk") == "file:src/generated":
            bindings.extend((asset, source / "src/generated" / asset.name)
                            for asset in typegen.package_files(KIT))
        target = source / "src/generated/methods.d.ts"
        generated = (target, typegen.render(KIT, "./sdk-generated").encode("utf-8"))
    targets = [target for _, target in bindings]
    if generated:
        targets.append(generated[0])
    for target in targets:
        if any(path.is_symlink() for path in (target, *target.parents) if path.is_relative_to(source)):
            raise ValueError(tr(f"SDK 文件路径不可使用符号链接: {target}", f"SDK paths cannot contain symbolic links: {target}"))
    for asset, target in bindings:
        if target.is_file() and target.read_bytes() == asset.read_bytes():
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(asset, target)
    if generated:
        target, content = generated
        if not target.is_file() or target.read_bytes() != content:
            target.write_bytes(content)


def create(args):
    """生成可直接查看的 App，并默认建立独立 Git 仓库。"""
    destination = args.app.absolute()
    if not validate_app.APP_ID.fullmatch(destination.name):
        raise ValueError(tr("项目目录名必须是合法 App ID", 'The project directory name must be a valid App ID'))
    if destination.exists() or destination.is_symlink():
        raise ValueError(tr(f"App 目录已存在: {destination}。请选择新的目录", f"The App directory already exists: {destination}. Choose a new directory."))
    if args.example and args.template != "js":
        raise ValueError(tr("示例使用原生 JS 模板", 'Examples require --template js. Use --template ts-vite without --example for a blank TypeScript project.'))
    if args.example:
        example = EXAMPLE_ALIASES.get(args.example, args.example)
        template = KIT / "examples" / example
    else:
        template = KIT / "templates" / ({
            "ts-vite": "ts-vite-app/web-app-vite-template",
            "js": "static-app/web-app-template",
        }[args.template])
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".r4-create-", dir=destination.parent) as workspace:
        project = Path(workspace) / destination.name
        shutil.copytree(template, project, ignore=shutil.ignore_patterns(
            "node_modules", "dist", ".venv", "__pycache__"))
        manifest = project / "app.json"
        app = read_json(manifest)
        app["id"] = destination.name
        app["name"] = args.name if args.name is not None else destination.name.replace("-", " ").title()
        validate_app.validate_manifest(project, app)
        manifest.write_text(json.dumps(app, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        sync_sdk(project)
        entry = project / app["entry"]
        # Opt-in pages use this marker to select their initial locale. User HTML
        # and the fixed-language examples can keep their existing lang attribute.
        page = entry.read_text(encoding="utf-8") if entry.is_file() else ""
        if "data-r4-language=" in page:
            page = re.sub(r'data-r4-language="(?:en|zh-CN|auto)"', f'data-r4-language="{args.lang}"', page, count=1)
            entry.write_text(page, encoding="utf-8")
        templates = KIT / "templates/project-docs"
        if args.lang == "en":
            templates /= "en"
        project_docs(project, destination, templates, args.lang)
        if not args.example:
            shutil.copytree(KIT / "templates/project-docs/tests", project / "tests")
        if args.command == "app":
            for template, name in (("plan.md", "plan.md"), ("agents.local.md.template", "agents.local.md")):
                shutil.copyfile(templates / template, project / name)
            with (project / ".gitignore").open("a", encoding="utf-8") as ignore:
                ignore.write("\nagents.local.md\n")
        if not args.no_git:
            subprocess.run(["git", "init", "--quiet", "--initial-branch=main", str(project)], check=True)
        if destination.exists() or destination.is_symlink():
            raise ValueError(tr(f"App 目录已存在: {destination}。请选择新的目录", f"The App directory already exists: {destination}. Choose a new directory."))
        project.rename(destination)
    print(destination)
    if project_config(destination).get("build"):
        print(tr("下一步：在 App 目录执行 npm ci 和 npm run build", 'Next, run npm ci and npm run build in the App directory'))
    dev_command = "dev" if args.command == "app" else "preview"
    print(tr(f"从工作区运行 ./r4 {dev_command} {destination}", f"From the workspace, run ./r4 {dev_command} {destination}"))


def project_docs(project, destination, templates, language):
    try:
        kit_link = quote(Path(os.path.relpath(KIT, destination)).as_posix())
    except ValueError:
        kit_link = quote(KIT.as_uri(), safe="/:%")
    for name in ("README.md", "AGENTS.md", "CHANGELOG.md"):
        template = (templates / name).read_text(encoding="utf-8")
        content = template.replace("{kit}", kit_link).replace("{version}", read_json(project / "app.json")["version"])
        if name == "README.md" and (project / "DEMO.md").is_file():
            if language == "en":
                demo = "DEMO.en.md" if (project / "DEMO.en.md").is_file() else "DEMO.md"
                label = "Example guide" if demo.endswith(".en.md") else "Example guide (Chinese)"
                content = content.rstrip() + f"\n\nSee the [{label}]({demo}).\n"
            else:
                content = content.rstrip() + "\n\n示例的功能、验收和修改入口见 [Demo 指南](DEMO.md)。\n"
        (project / name).write_text(content, encoding="utf-8")
    ignore = project / ".gitignore"
    if not ignore.exists():
        ignore.write_text("dist/\n.venv/\n", encoding="utf-8")


def revision(version):
    match = isinstance(version, str) and re.fullmatch(r"(\d+)\.(\d+)\.(\d+)-r(\d+)", version)
    if not match:
        raise ValueError(tr(f"无效平台版本: {version}", f"Invalid platform version: {version}"))
    return tuple(map(int, match.groups()))


def dependencies(spec, app):
    """只使用锁定的实现映射解析 Runtime、Service 和插件依赖。"""
    platform = read_json(KIT / "platform.lock.json")["implementation"]
    runtime = max((spec.get("runtimeMinimum", platform["runtimeMinimum"]), platform["runtimeMinimum"]), key=revision)
    if revision(runtime) > revision(platform["runtimeVersion"]) or tuple(
            map(int, app["minRuntimeVersion"].split("."))) > revision(runtime)[:3]:
        raise ValueError(tr("Runtime 最低版本与平台锁不兼容", 'The minimum Runtime version is incompatible with the platform lock'))
    result = [f"web-runtime (>= {runtime})"]
    plugins = spec.get("plugins", {})
    if not isinstance(plugins, dict):
        raise ValueError(tr("插件依赖必须是对象", 'Plugin dependencies must be an object'))
    for plugin, minimum in sorted(plugins.items()):
        binding = platform["plugins"].get(plugin)
        if not binding or revision(minimum) > revision(binding["packageVersion"]):
            raise ValueError(tr(f"锁定平台缺少兼容插件: {plugin} {minimum}", f"The locked platform lacks the required plugin: {plugin} {minimum}"))
        result.append(f"{binding['package']} (>= {minimum})")
    service = spec.get("serviceMinimum")
    if service:
        if revision(service) > revision(platform["serviceVersion"]):
            raise ValueError(tr("Service 最低版本高于锁定版本", 'The minimum Service version exceeds the locked version'))
        result.append(f"sdk-service (>= {service})")
    return result


def stage_file(source, stage, name):
    """只复制静态清单列出的文件，拒绝指向项目之外的文件。"""
    if not isinstance(name, str) or not validate_app.portable_path(name):
        raise ValueError(tr(f"无效运行文件路径: {name!r}", f"Invalid runtime file path: {name!r}"))
    relative = PurePosixPath(name)
    if relative.suffix.lower() not in STATIC_SUFFIXES or name in {CONFIG, LEGACY_CONFIG}:
        raise ValueError(tr(f"不支持的静态运行文件: {name}", f"Unsupported static runtime file: {name}"))
    fallback = ASSETS | {"app-shell.js": "framework/app-shell.js", "app-i18n.js": "framework/app-i18n.js"}
    actual = source / relative
    stop = source
    if name in fallback and not actual.exists() and not actual.is_symlink():
        actual = KIT / fallback[name]
        stop = KIT
    path = actual
    while path != stop:
        if path.is_symlink():
            raise ValueError(tr(f"运行文件不可使用符号链接: {name}", f"Runtime files cannot use symbolic links: {name}"))
        path = path.parent
    if name in ASSETS and actual.read_bytes() != (KIT / ASSETS[name]).read_bytes():
        raise ValueError(tr(f"{name} 与锁定 SDK 不一致，请运行 r4 sync-sdk", f"{name} differs from the locked SDK. Run r4 sync-sdk."))
    target = stage / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(actual, target)


def build_output(source, spec):
    """定位已构建的静态目录，拒绝过期清单或旧 SDK。"""
    build = spec.get("build")
    if build is None:
        return source
    if not isinstance(build, dict) or set(build) != {"command", "output"}:
        raise ValueError(tr("构建声明需要 command 和 output", 'The build configuration requires command and output'))
    command = build["command"]
    if not isinstance(command, list) or not command or not all(isinstance(arg, str) and arg for arg in command):
        raise ValueError(tr("构建命令必须是非空字符串数组", 'The build command must be a nonempty array of strings'))
    output = build["output"]
    if not isinstance(output, str) or not validate_app.portable_path(output):
        raise ValueError(tr("构建输出必须是 App 内的相对目录", 'Build output must be a relative directory within the App'))
    directory = source
    for part in PurePosixPath(output).parts:
        directory = directory / part
        if directory.is_symlink():
            raise ValueError(tr("构建输出目录不能使用符号链接", 'The build output directory cannot use symbolic links'))
    manifest = directory / "app.json"
    if not manifest.is_file():
        raise ValueError(tr(f"缺少构建产物: {output}/app.json。请先在项目目录执行 npm run build", f"Build output is missing: {output}/app.json. Run npm run build in the project directory."))
    if manifest.is_symlink() or manifest.read_bytes() != (source / "app.json").read_bytes():
        raise ValueError(tr("构建清单与源码不一致，请重新构建", 'The built manifest differs from source. Rebuild the App.'))
    for name in ("sdk.js", "app-lifecycle.js"):
        path = directory / name
        if not path.is_file() or path.is_symlink() or path.read_bytes() != (KIT / ASSETS[name]).read_bytes():
            raise ValueError(tr(f"构建产物的 {name} 与当前套件不一致，请运行 r4 sync-sdk 后重新构建", f"The built {name} differs from this kit. Run r4 sync-sdk and rebuild."))
    if newest_source(source, build_only=True) > manifest.stat().st_mtime_ns:
        raise ValueError(tr("源码比构建产物新，请在 App 目录重新执行 npm run build", 'Source files are newer than the build. Run npm run build in the App directory.'))
    return directory


def prepare(source, stage):
    """在临时目录组装生产资源，再运行 R4 静态校验器。"""
    if source.is_symlink():
        raise ValueError(tr("App 根目录不能使用符号链接", 'The App root cannot be a symbolic link'))
    spec = project_config(source)
    supported = {"schemaVersion", "manifest", "include", "runtimeMinimum", "plugins",
                 "serviceMinimum", "lifecycle", "sdk", "build"}
    if set(spec) - supported or spec.get("schemaVersion") != 1 or spec.get("manifest") != "app.json":
        raise ValueError(tr("本套件要求 schema v1 项目与静态运行产物", 'This kit requires a schema v1 project and static runtime files'))
    if spec.get("sdk", {}) not in ({}, {"orderlyHome": False}) or spec.get("lifecycle", "explicit") != "explicit":
        raise ValueError(tr("静态模板要求显式生命周期与套件默认 SDK 配置", "The static template requires explicit lifecycle and the kit's default SDK settings"))
    paths = spec.get("include")
    required = {"app.json", "sdk.js", "app-lifecycle.js"}
    if (not isinstance(paths, list) or not all(isinstance(name, str) for name in paths)
            or not required <= set(paths) or len(paths) != len(set(paths))):
        raise ValueError(tr("运行文件清单缺项或包含重复文件", 'The runtime file list is incomplete or contains duplicates'))
    payload = build_output(source, spec)
    stage.mkdir()
    for name in paths:
        stage_file(payload, stage, name)
    app = validate_app.read_manifest(stage)
    validate_app.validate_manifest(stage, app)
    validate_app.validate_tree(stage, app["entry"])
    validate_app.validate_references(stage, app["entry"])
    html = (stage / app["entry"]).read_text(encoding="utf-8")
    parser = validate_app.ResourceParser()
    parser.feed(html)
    if not parser.lifecycle:
        raise ValueError(tr("入口必须引用 app-lifecycle.js", 'The entry page must reference app-lifecycle.js'))
    return app, dependencies(spec, app)


def newest_source(source, *, build_only=False):
    root_files = [path for path in source.iterdir()
                  if not build_only or path.suffix.lower() in STATIC_SUFFIXES | {".ts", ".mjs", ".cjs"}]
    files = [*root_files, *(source / "src").rglob("*"), *(source / "public").rglob("*")]
    return max((path.stat().st_mtime_ns for path in files if path.is_file() and not path.is_symlink()),
               default=0)


class PreviewHandler(SimpleHTTPRequestHandler):

    def log_request(self, code="-", size="-"):
        super().log_request(code, size)
        if self.server.run_log and isinstance(code, int) and code >= 400:
            self.server.run_log.record("http.failed", status=code)


class PreviewServer(ThreadingHTTPServer):
    """通知用户重新校验快照，HTTP 仍只提供已校验的文件。"""

    def service_actions(self):
        try:
            current = newest_source(self.source)
        except OSError:
            current = None
        if self.modified_at != current:
            print(tr("App 文件已变化。请重启预览；TypeScript App 请先重新构建。", 'App files changed. Restart preview. Rebuild TypeScript Apps first.'), flush=True)
            self.modified_at = current
            if self.run_log:
                self.run_log.record("preview.source-changed")


def preview(source, stage, port, entry, run_log=None):
    """只提供完成校验的资源，同时避免预览器暴露源码目录。"""
    handler = partial(PreviewHandler, directory=str(stage))
    with PreviewServer(("127.0.0.1", port), handler) as server:
        server.source = source
        server.modified_at = newest_source(source)
        server.run_log = run_log
        if run_log:
            run_log.record("preview.listening", port=server.server_port)
        print(tr(f"预览地址 http://127.0.0.1:{server.server_port}/{entry}", f"Preview URL http://127.0.0.1:{server.server_port}/{entry}"), flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def simulate(args, run_log=None):
    """可选安装 MuJoCo 后启动回环仿真。"""
    try:
        from r4_sim.launch import run
    except ModuleNotFoundError as error:
        if error.name not in {"mujoco", "numpy", "yaml"}:
            raise
        raise ValueError(tr("请用 uv run --locked --extra simulation 启动 MuJoCo", 'Use uv run --locked --extra simulation to start MuJoCo')) from error
    if args.app is None:
        run(KIT, args.port, args.viewer, run_log=run_log, model=args.model)
        return
    with tempfile.TemporaryDirectory(prefix="r4-simulation-") as directory:
        source = args.app.absolute()
        stage = Path(directory) / source.name
        app, _ = prepare(source, stage)
        files = {path.relative_to(stage).as_posix(): path.read_bytes()
                 for path in stage.rglob("*") if path.is_file()}
        run(KIT, args.port, args.viewer, app, files, run_log=run_log, model=args.model)


def execute(args, run_log=None):
    if run_log:
        run_log.step("verify-sdk")
    verify_snapshot()
    if args.command == "simulate":
        run_log.step("simulate")
        simulate(args, run_log)
        return
    if args.command in ("create", "app"):
        create(args)
        return
    if args.command == "sync-sdk":
        sync_sdk(args.app.absolute())
        print(tr("已核对 App SDK。TypeScript 项目请重新执行 npm run build", 'App SDK verified. Run npm run build again for TypeScript projects.'))
        return
    with tempfile.TemporaryDirectory(prefix="r4-static-") as directory:
        source = args.app.absolute()
        stage = Path(directory) / source.name
        if run_log:
            run_log.step("prepare-app")
        app, depends = prepare(source, stage)
        if args.command in ("dev", "preview"):
            run_log.step("preview")
            preview(source, stage, args.port, app["entry"], run_log)
        elif args.command == "mock":
            import mock_device

            files = {path.relative_to(stage).as_posix(): path.read_bytes()
                     for path in stage.rglob("*") if path.is_file()}
            mock_device.run(app, files, read_json(KIT / "sdk/capabilities.json")["methods"],
                            args.port, args.fail, run_log)
        elif args.command == "test":
            from verify_docs import check_scripts, run_tests
            check_scripts(stage, app, project_config(source))
            count = run_tests(source)
            if not count:
                raise ValueError(tr("没有找到 tests/ 下的 Node 回归测试；参见 kit/docs/guides/testing.md", 'No Node tests found under tests/. See kit/docs/guides/testing.md.'))
            print(json.dumps({"status": "passed", "appId": app["id"], "version": app["version"],
                              "mode": "host", "tests": count, "deviceVerified": False}))
        elif args.command == "check":
            print(tr(f"检查通过: {app['id']} {app['version']}", f"Check passed: {app['id']} {app['version']}"))
        else:
            files = {path.relative_to(stage).as_posix(): path.read_bytes()
                     for path in stage.rglob("*") if path.is_file()}
            if args.command == "publish":
                import catalog

                output, _ = write_package(Path(directory) / "packages", app, files, ARCHITECTURE, depends)
                print(catalog.publish(args.catalog, output, app, depends, args.key).resolve())
                return
            output, digest = write_package(args.output, app, files, ARCHITECTURE, depends, force=args.force)
            print(tr(f"{output.resolve()}\nSHA256: {digest}\n权限: {', '.join(app['permissions'])}", f"{output.resolve()}\nSHA256: {digest}\nPermissions: {', '.join(app['permissions'])}"))


def create_arguments(parser, default):
    parser.add_argument("app", type=Path, help=tr("新建 App 的目录", "Directory for the new App"))
    parser.add_argument("--example", choices=("move-letter-block", "pomodoro", "word-game", "play-chess", "tetris",
                                              "web-tetris-gesture", "gesture-demo",
                                              "detect-objects", "pose-demo", *CAPABILITY_EXAMPLES, *EXAMPLE_ALIASES),
                        help=tr("复制套件示例", "Copy a kit example"))
    parser.add_argument("--template", choices=("js", "ts-vite", "app"), default=default,
                        help=tr("选择新项目模板", "Choose the new project template"))
    parser.add_argument("--name", help=tr("App 在设备上显示的名称", 'App name shown on the device'))
    parser.add_argument("--lang", choices=("en", "zh-CN"), default=locale(),
                        help=tr("项目文档和已本地化界面的初始语言", "Language for project docs and localized UI"))
    parser.add_argument("--no-git", action="store_true", help=tr("跳过独立 Git 仓库初始化", 'Skip Git repository initialization'))


def main():
    parser = argparse.ArgumentParser(
        prog="r4", description=tr(__doc__, "Create, preview, test, and package offline R4 Apps."),
        epilog=tr("用 r4 --lang en COMMAND 选择英文输出。",
                  "Use r4 --lang zh-CN COMMAND for Chinese output."))
    commands = parser.add_subparsers(dest="command", required=True)
    create_arguments(commands.add_parser("create", help=tr("创建独立 JS 或 TypeScript + Vite 项目", 'Create a standalone JS or TypeScript + Vite project')), "js")
    app_commands = commands.add_parser("app", help=tr("App 开发辅助", 'App development commands')).add_subparsers(dest="app_command", required=True)
    create_arguments(app_commands.add_parser("init", help=tr("创建带计划与本地上下文的 App", 'Create an App with a plan and local context')), "app")
    types = commands.add_parser("typegen", help=tr("从锁定契约生成开发类型", 'Generate development types from the locked contract'))
    type_mode = types.add_mutually_exclusive_group()
    type_mode.add_argument("--check", action="store_true")
    type_mode.add_argument("--package", type=Path, help=tr("组装离线声明包到新目录", 'Build an offline declaration package in a new directory'))
    sync = commands.add_parser("sync-sdk", help=tr("刷新 App 内的 SDK 文件", 'Refresh SDK files within an App'))
    sync.add_argument("app", type=Path)
    app_commands_help = {
        "dev": tr("启动本地开发预览", "Start the local development preview"),
        "preview": tr("预览已校验的运行文件", "Preview validated runtime files"),
        "check": tr("校验 App 清单与资源", "Validate the App manifest and resources"),
        "test": tr("运行 App 主机回归测试", "Run App tests on the host"),
        "package": tr("打包为本地 IPK", "Build a local IPK"),
    }
    for name, help_text in app_commands_help.items():
        command = commands.add_parser(name, help=help_text, description=help_text)
        command.add_argument("app", type=Path, help=tr("独立 App 目录", 'Standalone App directory'))
        if name in ("dev", "preview"):
            command.add_argument("--port", type=int, default=8000)
        if name == "package":
            command.add_argument("output", type=Path)
            command.add_argument("--force", action="store_true", help=tr("替换同名本地 IPK", 'Replace a local IPK with the same name'))
    mock = commands.add_parser("mock", help=tr("在回环地址运行 SDK Mock", 'Run the SDK mock on loopback'))
    mock.add_argument("app", type=Path)
    mock.add_argument("--port", type=int, default=8000)
    mock.add_argument("--fail", metavar="METHOD:CODE", help=tr("固定返回一个 Mock 故障", 'Return a fixed mock error'))
    publish = commands.add_parser("publish", help=tr("向本地私有目录发布签名 App", 'Publish a signed App to a local private catalog'))
    publish.add_argument("app", type=Path)
    publish.add_argument("--catalog", required=True, type=Path)
    publish.add_argument("--key", required=True, type=Path, help=tr("已有 SSH 签名密钥", 'Existing SSH signing key'))
    install = commands.add_parser("install", help=tr("验证签名并写入文件模拟目标", 'Verify signatures and install into a file-based test target'))
    install.add_argument("identifier", metavar="APP@VERSION")
    install.add_argument("--dev", required=True, action="store_true", help=tr("明确选择开发模拟", 'Explicitly select development simulation'))
    install.add_argument("--catalog", required=True, type=Path)
    install.add_argument("--target", required=True, type=Path, help=tr("本地文件模拟目录", 'Local file-based test directory'))
    install.add_argument("--allowed-signers", required=True, type=Path)
    install.add_argument("--signer", required=True)
    simulation = commands.add_parser("simulate", help=tr("运行本机 MuJoCo 仿真", 'Run local MuJoCo simulation'))
    simulation.add_argument("app", nargs="?", type=Path, help=tr("独立 App 目录，缺省使用取放演示", 'Standalone App directory. Defaults to the pick-and-place demo.'))
    simulation.add_argument("--port", type=int, default=8765)
    simulation.add_argument("--viewer", action="store_true", help=tr("同时打开 MuJoCo 3D 窗口", 'Also open the MuJoCo 3D viewer'))
    simulation.add_argument("--model", choices=("portable", "detailed"),
                            help=tr("场景模型，开启窗口默认 detailed，否则默认 portable", 'Scene model. Defaults to detailed with the viewer, portable otherwise.'))
    docs = commands.add_parser("verify-docs", help=tr("核对文档、入口、Node回归与验收包的一致性", 'Check docs, entry, Node tests, and package consistency'))
    docs.add_argument("app", type=Path)
    logs.add_arguments(commands.add_parser("logs", help=tr("查看最近运行或导出设备会话日志", 'Show the latest run or export device session logs')))
    args = parser.parse_args()
    if getattr(args, "template", None) == "app":
        args.template = "js"
        if not args.example:
            args.example = "pomodoro"
    try:
        if args.command == "install":
            import catalog

            print(json.dumps(catalog.install(args.identifier, args.catalog, args.target,
                                             args.allowed_signers, args.signer), ensure_ascii=False))
            return
        if args.command == "typegen":
            import typegen

            verify_snapshot()
            if args.package:
                typegen.pack(KIT, args.package)
            else:
                typegen.generate(KIT, args.check)
            return
        if args.command == "logs":
            logs.run(args, KIT.parent)
            return
        if args.command == "verify-docs":
            import verify_docs
            with tempfile.TemporaryDirectory(prefix="r4-docs-") as directory:
                source = args.app.absolute()
                stage = Path(directory) / source.name
                verify_snapshot()
                prepare(source, stage)
                print(json.dumps(verify_docs.verify(source, KIT, KIT.parent, stage), ensure_ascii=False))
            return
        if args.command == "simulate" and args.viewer and sys.platform == "darwin" and not os.environ.get("MJPYTHON_BIN"):
            launcher = Path(sys.executable).with_name("mjpython")
            # mjpython opens the venv's interpreter by path. uv-managed Python
            # resolves its sibling dynamic library relative to that path.
            library_name = f"libpython{sys.version_info.major}.{sys.version_info.minor}.dylib"
            library = Path(sys.base_prefix) / "lib" / library_name
            link = Path(sys.prefix) / "lib" / library_name
            if sys.prefix != sys.base_prefix and library.is_file():
                try:
                    link.symlink_to(library)
                except FileExistsError:
                    pass
            os.execv(launcher, [str(launcher), *sys.argv])
        context = nullcontext()
        if args.command in ("dev", "preview", "simulate", "mock"):
            app_name = args.app.absolute().name if args.app is not None else "mujoco-demo"
            context = RunLog(KIT.parent, args.command, app_name)
        with context as run_log:
            execute(args, run_log)
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, subprocess.SubprocessError, validate_app.ValidationError) as error:
        parser.exit(1, tr(f"失败: {error}\n", f"Error: {error}\n"))


if __name__ == "__main__":
    main()
