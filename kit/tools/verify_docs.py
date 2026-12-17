"""Validate App documentation claims against manifests, tests and local delivery artifacts.

Reads maintained Markdown references rather than modifying generated SDK snapshots.
Runs only the App's Node tests; never executes Markdown shell blocks or device commands.
"""
import hashlib
from html.parser import HTMLParser
import io
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import tarfile
from urllib.parse import unquote, urlsplit

from cli_locale import tr


# These are technical abbreviations, not error-code claims. Unknown uppercase
# inline identifiers remain errors; register error names in the applicable reference.
NON_ERROR_TERMS = {"ADC", "ADB", "AP", "API", "BOM", "CI", "CLI", "CPU", "CSS", "DNS",
                   "DOM", "GPIO", "HDMI", "HTML", "HTTP", "HTTPS", "I2C", "ID", "IMU",
                   "IP", "IPK", "JS", "JSON", "LED", "MAC", "MCU", "NFC", "OK", "OTA",
                   "PC", "PWM", "R4", "RAM", "ROM", "RPC", "SDK", "SHA256", "SPI",
                   "SSID", "TCP", "TS", "UART", "UI", "URI", "URL", "USB", "UV", "WAV",
                   "XY", "XYZ"}


class DocumentationError(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise DocumentationError(message)


class Scripts(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = []

    def handle_starttag(self, tag, attributes):
        if tag == "script":
            source = dict(attributes).get("src")
            if source:
                self.sources.append(source)


def check_scripts(runtime, manifest, spec):
    """Reject executable references omitted from the declared delivery files."""
    allowed = set(spec.get("include", []))
    entry = runtime / manifest["entry"]
    require(entry.is_file(), "运行入口不存在；构建型 App 请先完成生产构建")
    for html in [entry, *[runtime / name for name in allowed
                         if name.endswith(".html") and name != manifest["entry"]]]:
        require(html.is_file(), f"HTML 不存在: {html.name}")
        parser = Scripts()
        parser.feed(html.read_text(encoding="utf-8"))
        for source in parser.sources:
            url = urlsplit(source)
            require(not url.scheme and not url.netloc and not url.path.startswith("/"),
                    f"脚本必须是包内相对资源: {source}")
            target = (html.parent / unquote(url.path)).resolve()
            require(target.is_relative_to(runtime.resolve()), f"脚本越出运行目录: {source}")
            name = target.relative_to(runtime.resolve()).as_posix()
            require(name in allowed, f"r4.config.json.include 未覆盖脚本: {name}")
            require(target.is_file(), f"脚本不存在: {name}")


def run_tests(source):
    """Use observable Node TAP totals, never infer a count from source text."""
    tests = sorted(path for path in (source / "tests").rglob("*")
                   if path.is_file() and not path.is_symlink()
                   and re.search(r"\.test\.(?:cjs|mjs|js)$", path.name))
    if not tests:
        return 0
    node = shutil.which("node")
    require(node, tr("需要 Node 执行文档声明的 App 回归", "Node.js is required to run the App tests"))
    result = subprocess.run([node, "--test", "--test-reporter=tap",
                             *[str(path.relative_to(source)) for path in tests]],
                            cwd=source, capture_output=True, text=True, timeout=180)
    require(result.returncode == 0, tr("App 回归失败：\n", "App tests failed:\n") + (result.stdout + result.stderr)[-6000:])
    total = re.search(r"^# tests (\d+)\s*$", result.stdout, re.MULTILINE)
    require(total, tr("Node 未返回可核对的 TAP tests 总数", "Node did not return a TAP test count"))
    return int(total.group(1))


def reference_sets(kit):
    reference = kit / "docs/reference"
    errors = {
        code
        for name in ("errors.md", "example-error-codes.md")
        for code in re.findall(r"^## ([A-Z][A-Z0-9_]+)$",
                               (reference / name).read_text(), re.MULTILINE)
    }
    keys = set()
    for line in (reference / "keys.md").read_text().splitlines():
        if line.startswith("| ") and "`" in line:
            cells = line.split("|")
            if len(cells) >= 5:
                keys.update(re.findall(r"`([A-Za-z]+)`", cells[2] + cells[3]))
    return errors, keys


def check_markdown(source, version, count, errors, keys):
    """Check current claims; dated validation and changelog entries are historical."""
    documents = [source / name for name in ("README.md", "AGENTS.md")]
    documents += sorted((source / "docs").rglob("*.md"))
    checked = 0
    for path in documents:
        if not path.exists():
            continue
        text = path.read_text(encoding="utf-8")
        historical = path.name in {"validation.md", "CHANGELOG.md"} or "validation-history" in path.parts
        if not historical:
            for declared in re.findall(r"(?:当前版本|App\s*版本|App version|appVersion)[ ：:=]*`?(\d+\.\d+\.\d+(?:-\d+)?)", text):
                require(declared == version, f"{path.name}: App 版本声明 {declared} 与 app.json 不一致")
            for declared in re.findall(r"(\d+)\s*项(?:\s*(?:Node|本地|逻辑))?\s*(?:测试|回归)", text):
                require(int(declared) == count, f"{path.name}: 测试数量 {declared} 与实际 {count} 不一致")
        for code in re.findall(r"`([A-Z][A-Z0-9_]+)`", text):
            if code not in NON_ERROR_TERMS and not code.startswith(("R4_", "UV_", "SDK_")):
                require(code in errors, f"{path.name}: 错误码未登记于平台或示例错误参考: {code}")
        for kind, values in re.findall(r"<!--\s*r4-docs:(errors|keys)\s+([^>]+?)\s*-->", text):
            known = errors if kind == "errors" else keys
            for name in values.split():
                require(name in known, f"{path.name}: {kind} 未登记: {name}")
        for name in re.findall(r"(?:逻辑键|onKey)[ ：=]*`([A-Za-z]+)`", text):
            require(name in keys, f"{path.name}: 键名未登记 keys.md: {name}")
        checked += 1
    return checked


def check_package(path, digest, source, manifest, spec, compare_runtime=True):
    """Verify exact App identity and payload; never extract archive paths to disk."""
    require(path.suffix == ".ipk" and path.is_file() and not path.is_symlink(),
            f"文档引用的 IPK 不存在或不是普通文件: {path}")
    require(path.stat().st_size <= 72 * 1024 * 1024, "IPK 超过校验大小限制")
    require(re.fullmatch(r"[a-f0-9]{64}", digest or ""), "IPK SHA-256 格式错误")
    require(hashlib.sha256(path.read_bytes()).hexdigest() == digest, f"IPK SHA-256 不匹配: {path.name}")
    with tarfile.open(path) as archive:
        payload = archive.extractfile("./data.tar.gz")
        require(payload is not None, "IPK 缺少 data.tar.gz")
        data = payload.read(72 * 1024 * 1024 + 1)
    require(len(data) <= 72 * 1024 * 1024, "IPK 数据过大")
    prefix = ("usr", "share", "web-apps", manifest["id"])
    packaged_manifest = None
    delivered = set()
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        for item in archive:
            if item.isdir():
                continue
            parts = PurePosixPath(item.name).parts
            require(item.isfile() and parts[:4] == prefix and len(parts) > 4
                    and ".." not in parts and item.size <= 16 * 1024 * 1024,
                    "IPK 包含不支持的路径或资源")
            name = PurePosixPath(*parts[4:]).as_posix()
            require(name not in delivered, "IPK 含重复资源")
            delivered.add(name)
            body = archive.extractfile(item).read()
            if name == "app.json":
                packaged_manifest = json.loads(body)
            if compare_runtime:
                file = source / name
                require(file.is_file() and not file.is_symlink() and file.read_bytes() == body,
                        f"IPK 与本次运行内容不一致: {name}")
    require(packaged_manifest and packaged_manifest.get("version") == manifest["version"],
            "IPK 版本与 app.json 不一致")
    if compare_runtime:
        require(delivered == set(spec["include"]), "IPK 运行文件名单与 include 不一致")


def check_artifact_mentions(source, artifact):
    """Check explicit Markdown IPK links and SHA declarations against current evidence.

    Dated validation remains immutable and is not compared to current payload.
    Historical archive retention is a separate release responsibility.
    """
    documents = [source / "README.md", source / "AGENTS.md"]
    documents += sorted((source / "docs").rglob("*.md"))
    for document in documents:
        if not document.is_file() or document.name == "validation.md" or "validation-history" in document.parts:
            continue
        text = document.read_text()
        for target in re.findall(r"\]\(([^)]+\.ipk)\)", text):
            url = urlsplit(target)
            require(not url.scheme and not url.netloc, "IPK 文档链接需指向可核对的本地包")
            path = (document.parent / unquote(url.path)).resolve()
            require(path.is_file(), f"{document.name}: IPK 链接不存在: {target}")
            require(artifact is not None, "IPK 链接需要当前验证摘要中的 artifact")
            require(path == (source / artifact["path"]).resolve(), "当前文档 IPK 链接与摘要不同")
        for digest in re.findall(r"SHA-256[ ：:]*`?([a-f0-9]{64})", text):
            require(artifact and digest == artifact["sha256"], f"{document.name}: SHA-256 声明与摘要不一致")


def verify(source, kit, workspace, runtime=None):
    source = source.absolute()
    require(source.is_dir() and not source.is_symlink(), "App 必须是普通目录")
    manifest = json.loads((source / "app.json").read_text())
    spec = json.loads((source / "r4.config.json").read_text())
    runtime = runtime or source / spec.get("build", {}).get("output", ".")
    check_scripts(runtime, manifest, spec)
    count = run_tests(source)
    errors, keys = reference_sets(kit)
    documents = check_markdown(source, manifest["version"], count, errors, keys)
    summary_path = source / "docs/validation-summary.json"
    status = "not-recorded"
    artifact = None
    if summary_path.exists():
        summary = json.loads(summary_path.read_text())
        require(summary.get("appId") == manifest["id"] and summary.get("appVersion") == manifest["version"],
                "当前验证摘要版本与 app.json 不一致；先归档历史摘要，再记录当前验证，勿伪造沿用旧验收")
        require(summary.get("localRegressionTests") == count, "验证摘要测试数量与实际 Node tests 不一致")
        artifact = summary.get("artifact")
        require(isinstance(artifact, dict), "验证摘要需声明 artifact.path 和 artifact.sha256")
        path = (source / artifact.get("path", "")).absolute()
        require(path.resolve().is_relative_to(workspace.resolve()) or path.resolve().is_relative_to(source.resolve()),
                "IPK 必须位于工作区或 App 内")
        try:
            check_package(path, artifact.get("sha256"), runtime, manifest, spec)
        except tarfile.TarError as error:
            raise DocumentationError("IPK 归档格式无效") from error
        status = "recorded"
    check_artifact_mentions(source, artifact)
    return {"status":"passed", "appId":manifest["id"], "appVersion":manifest["version"],
            "tests":count, "documents":documents, "validation":status,
            "scope":"文档事实一致性；不证明新的真机或物理效果"}
