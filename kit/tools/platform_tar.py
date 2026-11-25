"""Verify offline web-platform tarballs without running archive content."""

import io
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import tarfile

from platform_release import json_object, require, sha256, token, verify_signature

MAX_FILES = 20000
MAX_TOTAL = 2 * 1024**3
MAX_FILE = 512 * 1024**2
MAX_METADATA = 8 * 1024**2
PLATFORM_PACKAGE = re.compile(r"(?:sdk-service|web-runtime|sdk-plugin-[a-z0-9-]+)")


def relative_name(name):
    require(isinstance(name, str) and name and "\\" not in name and ":" not in name and "\x00" not in name, "归档路径无效")
    path = PurePosixPath(name)
    require(not path.is_absolute() and all(part not in ("", ".", "..") for part in name.split("/")),
            "归档路径逃逸或不规范")
    return path


def read_small(archive, member):
    require(member.size <= MAX_METADATA, "发行元数据过大")
    with archive.extractfile(member) as stream:
        return stream.read()


def package_map(items):
    require(isinstance(items, list), "平台包清单无效")
    result = {}
    for item in items:
        name = item["name"]
        require(isinstance(name, str) and PLATFORM_PACKAGE.fullmatch(name) and name not in result,
                "平台包名越界或重复")
        token(item["version"])
        result[name] = item["version"]
    require({"sdk-service", "web-runtime"} <= result.keys(), "平台发行缺少 Service 或 Runtime")
    return result


def control_metadata(path):
    """Inspect the tar-based IPK control file; never execute maintainer scripts."""
    with tarfile.open(path, "r:*") as archive:
        members = [m for m in archive if PurePosixPath(m.name).name == "control.tar.gz"]
        require(len(members) == 1 and members[0].isfile() and members[0].size <= MAX_METADATA,
                "IPK control archive 无效")
        data = archive.extractfile(members[0]).read()
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
        members = [m for m in archive if PurePosixPath(m.name).name == "control"]
        require(len(members) == 1 and members[0].isfile() and members[0].size <= MAX_METADATA,
                "IPK control 无效")
        text = archive.extractfile(members[0]).read().decode("utf-8")
    return dict(line.split(": ", 1) for line in text.splitlines() if ": " in line)


def verify_tar(path, stage, entry, trust):
    """Check digest, safe members, SSH signature and the complete signed file set."""
    require(path.is_file() and not path.is_symlink(), "本地发行包必须是普通文件")
    if path.stat().st_size <= 1024:
        require(not path.read_bytes().startswith(b"version https://git-lfs.github.com/spec/v1"),
                "发行包仍为 Git LFS 指针，请先安装 Git LFS 并运行 git lfs pull")
    require(re.fullmatch(r"[a-f0-9]{64}", entry["sha256"]) and sha256(path) == entry["sha256"],
            "设备发行 tar.gz 的 SHA-256 不匹配")
    version = token(entry["id"])
    prefix = "web-platform-" + version
    with tarfile.open(path, "r:gz") as archive:
        members = {}
        seen = set()
        total = 0
        for member in archive:
            require(len(seen) < MAX_FILES, "归档文件过多")
            parts = relative_name(member.name).parts
            require(parts[0] == prefix and member.name not in seen, "归档根目录不匹配或路径重复")
            seen.add(member.name)
            require(member.isdir() or member.isfile(), "归档禁止链接和特殊文件")
            require(not member.sparse and 0 <= member.size <= MAX_FILE, "归档文件过大或为稀疏文件")
            if member.isdir():
                require(member.size == 0, "归档目录大小无效")
                continue
            require(len(parts) > 1, "归档根目录必须为目录")
            total += member.size
            require(total <= MAX_TOTAL, "归档解压体积超限")
            members["/".join(parts[1:])] = member
        signed_bytes = read_small(archive, members["bundle-manifest.json"])
        signature = stage / "bundle-manifest.json.sig"
        signature.write_bytes(read_small(archive, members[signature.name]))
        require(trust.is_file() and not trust.is_symlink(), "缺少受信发行公钥配置")
        require(isinstance(entry["signer"], str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9@._+-]{0,255}", entry["signer"]),
                "发行签名身份无效")
        verify_signature(signed_bytes, signature, trust, entry["signer"])
        bundle = json_object(signed_bytes)
        require(bundle.get("schemaVersion") == 1 and bundle.get("release") == version,
                "签名归档与所选发行不匹配")
        expected = {}
        for item in bundle["files"]:
            name = str(relative_name(item["file"]))
            require(name not in expected and name not in ("bundle-manifest.json", signature.name),
                    "签名文件列表重复或包含自身")
            require(type(item["size"]) is int and 0 <= item["size"] <= MAX_FILE
                    and re.fullmatch(r"[a-f0-9]{64}", item["sha256"]), "签名文件元数据无效")
            expected[name] = item
        require(set(members) == set(expected) | {"bundle-manifest.json", signature.name},
                "归档文件集合与签名清单不一致")
        for name, item in expected.items():
            require(members[name].size == item["size"], "归档文件大小不匹配")
            target = stage / name
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.extractfile(members[name]) as source, target.open("xb") as output:
                shutil.copyfileobj(source, output)
            require(sha256(target) == item["sha256"], "归档文件摘要不匹配: " + name)
        (stage / "bundle-manifest.json").write_bytes(signed_bytes)
    source = bundle["source"]
    require(source["tag"] == "v" + version and re.fullmatch(r"[a-f0-9]{40}", source["commit"])
            and sha256(stage / "manifest.json") == source["manifestSha256"], "原发行来源绑定无效")
    require(json_object((stage / "release.json").read_bytes()) == source, "发行来源记录不一致")
    original = json_object((stage / "manifest.json").read_bytes())
    require(original["release"] == version and original["architecture"] == bundle["architecture"]
            and bundle["model"] in original["deviceModels"], "原发行设备或架构不一致")
    bindings = original.get("contracts", {})
    versions = [b["version"] for b in [bindings.get("primary", original.get("contract")),
                                      *bindings.get("compatible", [])] if b]
    require(bundle["sdkContractVersion"] in versions, "发行未认证所声明的 SDK 契约")
    platforms = [c for c in original["components"] if c["role"] != "app"]
    expected_packages = [{"name": c["package"], **{k: c[k] for k in
                          ("version", "file", "sha256", "size", "architecture")}} for c in platforms]
    require(bundle["packages"] == expected_packages, "平台安装集合偏离原发行")
    package_map(bundle["packages"])
    for component in original["components"]:
        name = str(relative_name(component["file"]))
        require(name in expected and expected[name]["sha256"] == component["sha256"]
                and expected[name]["size"] == component["size"], "IPK 偏离原发行摘要")
        control = control_metadata(stage / name)
        require(all(control.get(key) == component[field] for key, field in
                    (("Package", "package"), ("Version", "version"), ("Architecture", "architecture"))),
                "IPK control 元数据不匹配")
    return bundle


def local_release(workspace, version, stage, trust=None):
    """Resolve a local immutable release; no network fallback or trust from archive."""
    version = token(version)
    directory = workspace / "packages/releases"
    require(not (workspace / "packages").is_symlink() and not directory.is_symlink(), "发行目录不能是符号链接")
    index = json_object((directory / "index.json").read_bytes())
    require(index.get("schemaVersion") == 1, "发行索引版本无效")
    entries = [e for e in index["releases"] if e["id"] == version]
    require(len(entries) == 1, "本地发行不存在或重复")
    entry = entries[0]
    require(entry["file"] == f"web-platform-{version}.tar.gz", "发行归档名称不匹配")
    path = directory / entry["file"]
    trust = trust or workspace / "kit/signing/allowed_signers"
    bundle = verify_tar(path, stage, entry, trust)
    config = json_object((stage / "platform-compat.json").read_bytes())
    require(config.get("schemaVersion") == 1 and config["sdkContractVersion"] == bundle["sdkContractVersion"],
            "归档兼容配置与签名契约不匹配")
    require(len(config["profiles"]) == 1, "归档须精确指定一个设备配置")
    profile = config["profiles"][0]
    packages = package_map(bundle["packages"])
    require(profile["model"] == bundle["model"] and profile["architecture"] == bundle["architecture"]
            and profile["compatible"] == [{"id": version, "packages": packages}]
            and profile["update"]["id"] == version and profile["update"]["packages"] == packages,
            "归档兼容配置与安装集合不匹配")
    profile["update"]["sha256"] = entry["sha256"]
    return path, config, bundle
