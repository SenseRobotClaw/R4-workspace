#!/usr/bin/env python3
"""在主机侧检查 Web App 是否满足 web-runtime 0.3.0 的静态约束。"""

from __future__ import annotations

from html.parser import HTMLParser
import json
import os
from pathlib import Path, PurePosixPath
import re
from urllib.parse import unquote, urlsplit
from cli_locale import tr


RUNTIME_VERSION = (0, 3, 0)
MAX_MANIFEST = 16 * 1024
MAX_FILE = 16 * 1024 * 1024
MAX_TOTAL = 64 * 1024 * 1024
MAX_ENTRIES = 4096
TOP_LEVEL_KEYS = {
    "schemaVersion", "id", "name", "version", "minRuntimeVersion", "entry",
    "display", "permissions", "network",
}
APP_ID = re.compile(r"^[a-z][a-z0-9-]{0,39}$")
APP_VERSION = re.compile(r"^[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}(?:-[1-9][0-9]{0,5})?$")
RUNTIME_VERSION_TEXT = re.compile(r"^[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$")
PERMISSION = re.compile(r"^[a-z][A-Za-z0-9]*(?:\.[a-z][A-Za-z0-9]*)+$")
CSS_URL = re.compile(r"url\(\s*(['\"]?)(.*?)\1\s*\)", re.IGNORECASE)


class ValidationError(Exception):
    pass


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValidationError(message)


def portable_path(value: str) -> bool:
    if not value or value.startswith("/") or "\\" in value or ":" in value:
        return False
    if any(ord(character) < 32 or ord(character) == 127 for character in value):
        return False
    return all(part and not part.startswith(".") for part in value.split("/"))


def parse_runtime_version(value: str) -> tuple[int, int, int]:
    return tuple(int(part) for part in value.split("."))  # type: ignore[return-value]


def read_manifest(root: Path) -> dict:
    path = root / "app.json"
    require(path.is_file() and not path.is_symlink(), tr("缺少普通文件 app.json", 'Missing regular app.json file'))
    require(path.stat().st_size <= MAX_MANIFEST, tr("app.json 超过 16 KiB", 'app.json exceeds 16 KiB'))
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeError, json.JSONDecodeError) as error:
        raise ValidationError(tr(f"app.json 无法读取或不是有效 UTF-8 JSON: {error}", f"app.json cannot be read as valid UTF-8 JSON: {error}")) from error
    require(isinstance(value, dict), tr("app.json 顶层必须是对象", 'app.json must contain a JSON object'))
    missing = sorted(TOP_LEVEL_KEYS - value.keys())
    unexpected = sorted(value.keys() - TOP_LEVEL_KEYS)
    require(not (missing or unexpected), tr(f"app.json 缺少字段 {missing}，额外字段 {unexpected}", f"app.json has missing fields {missing} and unexpected fields {unexpected}"))
    return value


def validate_manifest(root: Path, app: dict) -> None:
    require(type(app["schemaVersion"]) is int and app["schemaVersion"] == 1,
            tr("schemaVersion 必须是数字 1", 'schemaVersion must be the number 1'))
    require(isinstance(app["id"], str) and APP_ID.fullmatch(app["id"]) is not None,
            tr("id 格式无效", 'Invalid App ID format'))
    require(root.name == app["id"], tr(f"目录名应与 id 一致：{root.name!r} != {app['id']!r}", f"The directory name must match the App ID: {root.name!r} != {app['id']!r}"))
    require(isinstance(app["name"], str) and 0 < len(app["name"]) <= 80,
            tr("name 必须非空且最长 80 字符", 'name must contain 1 to 80 characters'))
    require(isinstance(app["version"], str) and APP_VERSION.fullmatch(app["version"]) is not None,
            tr("version 格式无效", 'Invalid App version format'))

    minimum = app["minRuntimeVersion"]
    require(isinstance(minimum, str) and RUNTIME_VERSION_TEXT.fullmatch(minimum) is not None,
            tr("minRuntimeVersion 必须是三段数字版本", 'minRuntimeVersion must be a three-part numeric version'))
    require(parse_runtime_version(minimum) <= RUNTIME_VERSION,
            tr(f"minRuntimeVersion 高于校验器基线 {'.'.join(map(str, RUNTIME_VERSION))}", f"minRuntimeVersion exceeds the validator baseline {'.'.join(map(str, RUNTIME_VERSION))}"))

    entry = app["entry"]
    require(isinstance(entry, str) and portable_path(entry) and entry.endswith(".html"),
            tr("entry 必须是安全的相对 HTML 路径", 'entry must be a safe relative HTML path'))
    require(app["display"] == {"orientation": "landscape", "fullscreen": True},
            tr("display 当前只能为 landscape + fullscreen", 'display must use landscape orientation and fullscreen'))
    network = app["network"]
    require(isinstance(network, dict), tr("network 必须是对象", 'network must be an object'))
    mode = network.get("mode")
    if mode in ("deny", "allow"):
        require(network == {"mode": mode}, tr(f"network.mode={mode} 不能包含额外字段", f"network.mode={mode} does not accept extra fields"))
    elif mode == "allowlist":
        origins = network.get("origins")
        require(set(network) == {"mode", "origins"}, tr("allowlist 只能包含 mode 和 origins", 'allowlist accepts only mode and origins'))
        require(isinstance(origins, list) and origins and
                all(isinstance(origin, str) for origin in origins) and
                len(origins) == len(set(origins)),
                tr("allowlist.origins 必须是非空且不重复的数组", 'allowlist.origins must be a nonempty array with no duplicates'))
        for origin in origins:
            require(isinstance(origin, str) and re.fullmatch(r"https?://[^/?#]+", origin) is not None,
                    tr("allowlist.origins 必须是无路径、查询或片段的 HTTP(S) 来源", 'allowlist.origins must contain HTTP(S) origins without paths, queries, or fragments'))
    else:
        raise ValidationError(tr("network.mode 必须为 deny、allow 或 allowlist", 'network.mode must be deny, allow, or allowlist'))

    permissions = app["permissions"]
    require(isinstance(permissions, list), tr("permissions 必须是数组", 'permissions must be an array'))
    require(all(isinstance(item, str) and len(item) <= 80 and PERMISSION.fullmatch(item)
                for item in permissions), tr("permissions 含无效权限名", 'permissions contains an invalid permission name'))
    require(len(permissions) == len(set(permissions)), tr("permissions 不能重复", 'permissions cannot contain duplicates'))


def validate_tree(root: Path, entry: str) -> None:
    require(root.is_dir() and not root.is_symlink(), tr("App 根必须是真实目录，不能是符号链接", 'The App root must be a real directory, not a symbolic link'))
    total = 0
    count = 0
    for current, directories, files in os.walk(root, followlinks=False):
        current_path = Path(current)
        for name in directories + files:
            path = current_path / name
            relative = path.relative_to(root).as_posix()
            count += 1
            require(count <= MAX_ENTRIES, tr(f"目录条目超过 {MAX_ENTRIES}", f"The App exceeds {MAX_ENTRIES} directory entries"))
            require(portable_path(relative), tr(f"不安全的资源路径: {relative}", f"Unsafe resource path: {relative}"))
            require(not path.is_symlink(), tr(f"资源不能是符号链接: {relative}", f"A resource cannot be a symbolic link: {relative}"))
            if path.is_dir():
                continue
            require(path.is_file() and os.access(path, os.R_OK), tr(f"资源不是可读普通文件: {relative}", f"Resource is not a readable regular file: {relative}"))
            size = path.stat().st_size
            require(size <= MAX_FILE, tr(f"单个资源超过 16 MiB: {relative}", f"Resource exceeds 16 MiB: {relative}"))
            total += size
            require(total <= MAX_TOTAL, tr("App 资源总量超过 64 MiB", 'App assets exceed 64 MiB'))

    entry_path = root / PurePosixPath(entry)
    require(entry_path.is_file() and not entry_path.is_symlink(), tr(f"入口不存在: {entry}", f"Entry page does not exist: {entry}"))
    require(entry_path.stat().st_size > 0 and os.access(entry_path, os.R_OK), tr(f"入口为空或不可读: {entry}", f"Entry page is empty or unreadable: {entry}"))


class ResourceParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.references: list[str] = []
        self.module_scripts: list[str] = []
        self.lifecycle = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        normalized = {name.lower(): value for name, value in attrs}
        if tag.lower() == "script" and (normalized.get("type") or "").lower() == "module":
            self.module_scripts.append(normalized.get("src") or "<inline>")
        if tag.lower() == "script" and normalized.get("src") in ("app-lifecycle.js", "./app-lifecycle.js"):
            require(normalized.get("data-lifecycle") != "legacy", tr("入口不能启用旧版自动生命周期", 'The entry page cannot enable legacy automatic lifecycle'))
            self.lifecycle = True
        for name, value in attrs:
            if value and name.lower() in {"src", "href", "poster"}:
                self.references.append(value.strip())


def validate_reference(root: Path, source: Path, reference: str) -> None:
    if not reference or reference.startswith("#"):
        return
    parsed = urlsplit(reference)
    require(not parsed.scheme and not parsed.netloc, tr(f"禁止远程或带协议资源: {source.name}: {reference}", f"Remote or protocol-qualified resources are forbidden: {source.name}: {reference}"))
    path = unquote(parsed.path)
    require(path and not path.startswith("/") and "\\" not in path and ":" not in path
            and not any(ord(character) < 32 or ord(character) == 127 for character in path),
            tr(f"资源必须使用安全相对路径: {source.name}: {reference}", f"Use a safe relative resource path: {source.name}: {reference}"))
    target = (source.parent / PurePosixPath(path)).resolve()
    try:
        relative = target.relative_to(root.resolve()).as_posix()
    except ValueError as error:
        raise ValidationError(tr(f"资源引用越出 App: {source.name}: {reference}", f"Resource points outside the App: {source.name}: {reference}")) from error
    require(portable_path(relative), tr(f"资源引用解析为不安全路径: {source.name}: {reference}", f"Resource resolves to an unsafe path: {source.name}: {reference}"))
    require(target.is_file() and not target.is_symlink(),
            tr(f"资源引用不存在或不是普通文件: {source.name}: {reference}", f"Resource is missing or not a regular file: {source.name}: {reference}"))


def validate_references(root: Path, entry: str) -> None:
    entry_path = root / PurePosixPath(entry)
    try:
        html = entry_path.read_text(encoding="utf-8")
    except (OSError, UnicodeError) as error:
        raise ValidationError(tr(f"入口必须是可读 UTF-8 HTML: {error}", f"The entry must be readable UTF-8 HTML: {error}")) from error
    parser = ResourceParser()
    parser.feed(html)
    require(not parser.module_scripts,
            tr(f"R4 生产入口要求普通脚本，发现模块脚本: {', '.join(parser.module_scripts)}", f"The R4 production entry requires classic scripts. Found module scripts: {', '.join(parser.module_scripts)}"))
    for reference in parser.references:
        validate_reference(root, entry_path, reference)

    for css_path in root.rglob("*.css"):
        try:
            css = css_path.read_text(encoding="utf-8")
        except (OSError, UnicodeError) as error:
            raise ValidationError(tr(f"CSS 必须是可读 UTF-8: {css_path.relative_to(root)}: {error}", f"CSS must be readable UTF-8: {css_path.relative_to(root)}: {error}")) from error
        for match in CSS_URL.finditer(css):
            validate_reference(root, css_path, match.group(2).strip())
