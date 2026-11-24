"""Signed offline App catalog and file-only development installation receipts."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from zipfile import BadZipFile, ZipFile

from platform_release import require, token
from validate_app import APP_ID, APP_VERSION, PERMISSION

NAMESPACE = "r4-app-catalog-v1"
MAX_IPK = 72 * 1024 * 1024
MAX_MANIFEST = 16 * 1024
MAX_SIGNATURE = 8192
MEMBERS = {"manifest.json", "manifest.json.sig", "app.ipk"}


def validate(manifest):
    require(isinstance(manifest, dict) and set(manifest) == {
        "schemaVersion", "appId", "version", "permissions", "dependencies", "sha256", "size",
    }, "目录清单字段不一致")
    require(type(manifest["schemaVersion"]) is int and manifest["schemaVersion"] == 1, "目录清单版本无效")
    require(isinstance(manifest["appId"], str) and APP_ID.fullmatch(manifest["appId"]), "无效 App ID")
    require(isinstance(manifest["version"], str) and APP_VERSION.fullmatch(manifest["version"]), "无效 App 版本")
    perms = manifest["permissions"]
    require(isinstance(perms, list) and all(isinstance(p, str) and PERMISSION.fullmatch(p) for p in perms)
            and perms == sorted(set(perms)), "目录清单权限无效")
    deps = manifest["dependencies"]
    require(isinstance(deps, list) and all(isinstance(d, str)
            and re.fullmatch(r"[a-z0-9-]+ \(>= \d+\.\d+\.\d+-r\d+\)", d) for d in deps)
            and len(deps) == len(set(deps)), "目录清单依赖无效")
    require(type(manifest["size"]) is int and 0 < manifest["size"] <= MAX_IPK, "目录清单大小无效")
    require(isinstance(manifest["sha256"], str) and re.fullmatch(r"[a-f0-9]{64}", manifest["sha256"]),
            "目录清单摘要无效")


def encode(value):
    return (json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n").encode()


def plain_directory(path):
    path.mkdir(parents=True, exist_ok=True)
    require(path.is_dir() and not path.is_symlink(), "目录须为普通目录")


def publish(directory, package, app, dependencies, key):
    """Sign manifest bytes and publish a single immutable bundle."""
    payload = package.read_bytes()
    manifest = {"schemaVersion": 1, "appId": app["id"], "version": app["version"],
                "permissions": sorted(app["permissions"]), "dependencies": dependencies,
                "sha256": hashlib.sha256(payload).hexdigest(), "size": len(payload)}
    validate(manifest)
    data = encode(manifest)
    require(len(data) <= MAX_MANIFEST, "目录清单过长")
    plain_directory(directory)
    with tempfile.TemporaryDirectory(prefix=".r4-publish-", dir=directory) as work:
        path = Path(work) / "manifest.json"
        path.write_bytes(data)
        signed = subprocess.run(["ssh-keygen", "-Y", "sign", "-f", str(key.absolute()), "-n", NAMESPACE, str(path)],
                                stdin=subprocess.DEVNULL, capture_output=True, timeout=20)
        require(signed.returncode == 0, "目录清单签名失败，请检查 SSH 私钥或 SSH agent")
        signature = path.with_suffix(".json.sig").read_bytes()
        require(len(signature) <= MAX_SIGNATURE, "签名过长")
        staged = Path(work) / "bundle.zip"
        with ZipFile(staged, "w") as zipfile:
            zipfile.writestr("manifest.json", data)
            zipfile.writestr("manifest.json.sig", signature)
            zipfile.writestr("app.ipk", payload)
        destination = directory / f"{app['id']}@{app['version']}.zip"
        try:
            output = destination.open("xb")
        except FileExistsError as error:
            raise ValueError(f"目录版本已存在，拒绝覆盖: {destination}") from error
        try:
            with output, staged.open("rb") as source:
                shutil.copyfileobj(source, output)
                output.flush()
                os.fsync(output.fileno())
        except BaseException:
            destination.unlink()
            raise
    return destination


def unique_json(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs), "目录清单包含重复字段")
    return result


def verify(bundle, app_id, version, allowed_signers, signer):
    require(bundle.is_file() and not bundle.is_symlink()
            and bundle.stat().st_size <= MAX_IPK + MAX_MANIFEST + MAX_SIGNATURE + 4096,
            "签名目录包不存在或大小无效")
    require(allowed_signers.is_file(), "需要可信 allowed_signers 文件")
    with ZipFile(bundle) as zipfile:
        entries = zipfile.infolist()
        require(len(entries) == len(MEMBERS) and {item.filename for item in entries} == MEMBERS,
                "目录包文件集合不一致")
        limits = {"manifest.json": MAX_MANIFEST, "manifest.json.sig": MAX_SIGNATURE, "app.ipk": MAX_IPK}
        require(all(0 < item.file_size <= limits[item.filename] and item.compress_type == 0 for item in entries),
                "目录包含不支持的压缩或大小")
        data = zipfile.read("manifest.json")
        with tempfile.TemporaryDirectory(prefix="r4-catalog-verify-") as work:
            signature = Path(work) / "signature"
            signature.write_bytes(zipfile.read("manifest.json.sig"))
            result = subprocess.run(["ssh-keygen", "-Y", "verify", "-f", str(allowed_signers.absolute()),
                                     "-I", token(signer), "-n", NAMESPACE, "-s", str(signature)],
                                    input=data, capture_output=True, timeout=20)
            require(result.returncode == 0, "App 目录签名校验失败")
        manifest = json.loads(data, object_pairs_hook=unique_json)
        validate(manifest)
        require(manifest["appId"] == app_id and manifest["version"] == version, "目录包 App 身份不匹配")
        payload = zipfile.read("app.ipk")
        require(len(payload) == manifest["size"] and hashlib.sha256(payload).hexdigest() == manifest["sha256"],
                "目录 IPK 大小或 SHA-256 不匹配")
    return manifest, payload


def install(identifier, directory, target, allowed_signers, signer):
    """File fixture only. Install the verified IPK and receipt as one directory."""
    app_id, separator, version = identifier.partition("@")
    require(separator and APP_ID.fullmatch(app_id) and APP_VERSION.fullmatch(version), "安装标识须为 App ID@版本")
    try:
        manifest, payload = verify(directory / f"{identifier}.zip", app_id, version, allowed_signers, signer)
    except BadZipFile as error:
        raise ValueError("无效或受损的 App 目录 ZIP") from error
    plain_directory(target)
    destination = target / identifier
    receipt = {**manifest, "mode": "file-simulation", "deviceVerified": False}
    state_path = target / "device-state.json"
    lock = target / ".r4-install.lock"
    try:
        lock.mkdir()
    except FileExistsError as error:
        raise ValueError(
            f"模拟安装锁已存在: {lock}。确认所有主机的安装进程已结束后，"
            "仅用 rmdir 移除遗留的空锁目录再重试"
        ) from error
    try:
        if state_path.exists() or state_path.is_symlink():
            require(state_path.is_file() and not state_path.is_symlink()
                    and state_path.stat().st_size <= 4096, "无效的文件模拟状态")
            state = json.loads(state_path.read_bytes(), object_pairs_hook=unique_json)
            require(isinstance(state, dict) and state.get("running") is False
                    and state.get("busy") is False and state.get("outcomeUnknown") is False,
                    "文件模拟目标未停止、忙碌或结果未知")
        require(not destination.exists() and not destination.is_symlink(), "模拟目标已安装此版本")
        with tempfile.TemporaryDirectory(prefix=".r4-file-install-", dir=target) as work:
            staged = Path(work) / identifier
            staged.mkdir()
            (staged / "app.ipk").write_bytes(payload)
            (staged / "receipt.json").write_bytes(encode(receipt))
            staged.rename(destination)
    finally:
        lock.rmdir()
    return receipt
