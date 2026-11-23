"""Fetch and verify a device platform release without executing archive content."""

import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
from urllib.parse import urlparse
from urllib.request import urlopen
from zipfile import ZipFile


def require(condition, message):
    if not condition:
        raise ValueError(message)


def token(value):
    require(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._+-]{0,127}", value),
            "发行标识或文件名格式无效")
    return value


def safe_directory(parent, name):
    path = parent / token(name)
    require(not path.is_symlink(), f"受管路径不能是符号链接 {path}")
    path.mkdir(exist_ok=True)
    return path


def sha256(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def json_object(data):
    result = json.loads(data)
    require(isinstance(result, dict), "JSON 顶层必须是对象")
    return result


def fetch_release(cache, temporary, release, source, workspace):
    """Return the cached ZIP or a staged download with the expected digest."""
    directory = safe_directory(cache, release["id"])
    entry = directory / "platform.zip"
    require(not entry.is_symlink(), "发行缓存路径不能是符号链接")
    expected = release["sha256"]
    require(isinstance(expected, str) and re.fullmatch("[a-f0-9]{64}", expected),
            "发行配置缺少有效 SHA-256")
    if entry.exists() and sha256(entry) == expected:
        return entry, entry
    pending = temporary / "release.zip"
    with pending.open("xb") as dest:
        if source:
            local = source.resolve(strict=True)
            require(not local.is_relative_to((workspace / "apps").resolve()),
                    "签名包应放在套件或外部发行目录")
            with local.open("rb") as stream:
                shutil.copyfileobj(stream, dest)
        else:
            url = urlparse(release["url"] or "")
            require(url.scheme == "https" and url.hostname and not url.username and
                    not url.password, "该发行尚无可用的 HTTPS 下载地址")
            with urlopen(url.geturl(), timeout=30) as response:
                require(urlparse(response.geturl()).scheme == "https", "发行下载必须使用 HTTPS")
                shutil.copyfileobj(response, dest)
    require(sha256(pending) == expected, "设备发行 ZIP 的 SHA-256 不匹配")
    return pending, entry


def verify_signature(manifest_bytes, sig, trust, signer):
    result = subprocess.run(
        ["ssh-keygen", "-Y", "verify", "-f", str(trust), "-I", signer,
         "-n", "r4-platform-release", "-s", str(sig)],
        input=manifest_bytes, capture_output=True, timeout=30,
    )
    require(result.returncode == 0, "设备发行清单签名校验失败")


def verify_release(archive_path, stage, profile, release, config_path):
    """Verify the signed manifest, exact component set and every IPK digest."""
    require(sha256(archive_path) == release["sha256"], "设备发行 ZIP 的 SHA-256 不匹配")
    signed = release["signature"]
    config_root = config_path.parent.resolve()
    trust = (config_root / signed["allowedSigners"]).resolve(strict=True)
    require(trust.is_relative_to(config_root), "发行签名信任文件须随兼容清单提供")
    with ZipFile(archive_path) as archive:
        names = archive.namelist()
        require(len(set(names)) == len(names), "发行包有重复文件名")
        for name in names:
            token(name)
        manifest_bytes = archive.read("manifest.json")
        signature = stage / "manifest.json.sig"
        signature.write_bytes(archive.read(signature.name))
        verify_signature(manifest_bytes, signature, trust, token(signed["signer"]))
        manifest = json_object(manifest_bytes)
        require(manifest.get("schemaVersion") == 1 and manifest.get("release") == release["id"]
                and manifest.get("sdkContractVersion") == profile["sdkContractVersion"]
                and manifest.get("model") == profile["model"]
                and manifest.get("architecture") == profile["architecture"], "签名清单与兼容配置不匹配")
        packages = manifest["packages"]
        require(isinstance(packages, list), "签名清单的 packages 必须为列表")
        expected = release["packages"]
        require(len(packages) == len(expected) and
                {item["name"]: item["version"] for item in packages} == expected, "发行组件名单不匹配")
        filenames = {token(item["file"]) for item in packages}
        require(len(filenames) == len(packages) and
                set(names) == filenames | {"manifest.json", "manifest.json.sig"},
                "发行包含白名单之外的文件")
        for item in packages:
            filename = item["file"]
            require(filename.endswith(".ipk"), "设备组件必须为 IPK")
            target = stage / filename
            with archive.open(filename) as stream, target.open("xb") as output:
                shutil.copyfileobj(stream, output)
            require(sha256(target) == item["sha256"], f"组件摘要校验失败 {filename}")
        path = stage / "manifest.json"
        path.write_bytes(manifest_bytes)
    return path
