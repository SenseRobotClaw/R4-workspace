#!/usr/bin/env python3
"""在宿主机回环地址托管 Web App，并把 HTTP RPC 转发到 sdk-service Remote TCP。"""

import argparse
import base64
import json
import mimetypes
import re
import secrets
import socket
import struct
import sys
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit


MAX_BODY = 16 * 1024 * 1024
MAX_STATIC = 16 * 1024 * 1024
MAX_AUDIO = 1024 * 1024
METHOD = re.compile(r"^[a-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)+$")
APP_ID = re.compile(r"^[a-z][a-z0-9-]{0,39}$")
ALLOWED_SUFFIXES = {
    ".css", ".html", ".ico", ".jpeg", ".jpg", ".js", ".json", ".png",
    ".svg", ".wav", ".mp3", ".woff", ".woff2",
}


class AdapterError(Exception):
    """包含公共 SDK 错误码且不会触发自动重试的适配器错误。"""

    def __init__(self, code, message, native_code=None, unresolved=False):
        super().__init__(message)
        self.code = code
        self.native_code = native_code
        # unresolved=True 只用于“请求已发出但结果无法确定”的链路故障。
        # Service 的结构化拒绝（权限、门控、资源缺失、参数非法等）在派发前返回，
        # 没有副作用，不能触发结果未知门禁，否则一次无害拒绝会锁死后续所有动作。
        self.unresolved = unresolved

    def value(self):
        result = {"code": self.code, "message": str(self), "retryable": False}
        if type(self.native_code) is int:
            result["nativeCode"] = self.native_code
        return result


class RemoteClient:
    """串行发送四字节大端长度帧；响应丢失后不重发原请求。"""

    def __init__(self, host, port):
        self.address = (host, port)
        self.app_directories = {}
        self.socket = None
        self.sequence = 0

    def set_app_directories(self, apps):
        """只允许 Remote 页面实际发现并校验过的 App 提供音频资源。"""
        self.app_directories = {app["id"]: app["directory"] for app in apps}

    def attach_audio_resource(self, method, params, request):
        """将 PC 上的 App WAV/MP3 以内联资源附到单次 audio.play 请求。"""
        if method != "audio.play":
            return
        uri = params.get("uri")
        prefix = "app:///apps/"
        if not isinstance(uri, str) or not uri.startswith(prefix):
            return
        rest = uri[len(prefix):]
        owner, separator, relative = rest.partition("/")
        parts = relative.split("/")
        if (not separator or not APP_ID.fullmatch(owner)
                or not relative.startswith("audio/") or not relative.endswith((".wav", ".mp3"))
                or relative.startswith("/") or "\\" in relative or ":" in relative
                or any(part in {"", ".", ".."} for part in parts)):
            raise AdapterError("INVALID_ARGUMENT", "Invalid App audio URI")

        root = self.app_directories.get(owner)
        if root is None:
            raise AdapterError("UNAVAILABLE", "Owning App audio directory is unavailable")
        current = root
        for part in parts:
            current /= part
            if current.is_symlink():
                raise AdapterError("UNAVAILABLE", "App audio resource is unavailable")
        try:
            path = current.resolve(strict=True)
            size = path.stat().st_size
        except OSError as error:
            raise AdapterError("UNAVAILABLE", "App audio resource is unavailable") from error
        if (root not in path.parents or not path.is_file()
                or not 0 < size <= MAX_AUDIO):
            raise AdapterError("UNAVAILABLE", "App audio resource is unavailable")
        try:
            data = path.read_bytes()
        except OSError as error:
            raise AdapterError("UNAVAILABLE", "Cannot read App audio resource") from error
        if len(data) != size:
            raise AdapterError("UNAVAILABLE", "Cannot read complete App audio resource")
        request["inlineResources"] = [{
            "uri": uri,
            "mimeType": "audio/mpeg" if relative.endswith(".mp3") else "audio/wav",
            "data": base64.b64encode(data).decode("ascii"),
        }]

    def close(self):
        if self.socket is not None:
            try:
                self.socket.close()
            finally:
                self.socket = None

    def connect(self):
        if self.socket is not None:
            return
        try:
            self.socket = socket.create_connection(self.address, timeout=3)
            self.socket.settimeout(65)
        except OSError as error:
            self.close()
            raise AdapterError("UNAVAILABLE", "Remote SDK service is unavailable") from error

    def receive_exactly(self, size):
        data = bytearray()
        while len(data) < size:
            chunk = self.socket.recv(size - len(data))
            if not chunk:
                raise OSError("Remote SDK connection closed")
            data.extend(chunk)
        return bytes(data)

    def invoke(self, method, params, app_id, app_version, session_id, trace_id):
        self.sequence += 1
        request_id = str(self.sequence)
        request = {
            "jsonrpc": "2.0",
            "id": request_id,
            "method": method,
            "params": params,
            "meta": {
                "appId": app_id,
                "appVersion": app_version,
                "sessionId": session_id,
                "traceId": trace_id,
            },
        }
        self.attach_audio_resource(method, params, request)
        raw = json.dumps(request, separators=(",", ":"), allow_nan=False).encode()
        if not raw or len(raw) > MAX_BODY:
            raise AdapterError("INVALID_ARGUMENT", "Remote request is too large")
        self.connect()
        sent = False
        try:
            self.socket.sendall(struct.pack(">I", len(raw)) + raw)
            sent = True
            size = struct.unpack(">I", self.receive_exactly(4))[0]
            if not 0 < size <= MAX_BODY:
                raise ValueError("Invalid remote frame size")
            reply = json.loads(self.receive_exactly(size))
        except socket.timeout as error:
            self.close()
            message = "Remote response timed out"
            if sent:
                message += "; operation outcome is unknown"
            raise AdapterError("TIMEOUT", message, unresolved=sent) from error
        except (OSError, ValueError, json.JSONDecodeError) as error:
            self.close()
            message = "Remote response was lost or invalid"
            if sent:
                message += "; operation outcome may be unknown"
            raise AdapterError("UNAVAILABLE", message, unresolved=sent) from error
        if (not isinstance(reply, dict) or reply.get("jsonrpc") != "2.0"
                or str(reply.get("id")) != request_id
                or (("result" in reply) == ("error" in reply))):
            self.close()
            raise AdapterError("INTERNAL", "Invalid remote SDK response", unresolved=True)
        if "error" in reply:
            error = reply["error"] if isinstance(reply["error"], dict) else {}
            data = error.get("data") if isinstance(error.get("data"), dict) else {}
            raise AdapterError(data.get("sdkCode", "INTERNAL"),
                               error.get("message", "Remote SDK error"),
                               data.get("nativeCode"))
        if not isinstance(reply["result"], dict):
            raise AdapterError("INTERNAL", "Remote SDK result must be an object", unresolved=True)
        return reply["result"]


class AdapterRuntime:
    """维护单个 Remote 连接、只读动作集合和结果未知门禁。"""

    def __init__(self, remote, primary_app):
        self.remote = remote
        self.primary_app = primary_app
        self.session_id = "browser-" + uuid.uuid4().hex
        self.lock = threading.Lock()
        self.read_actions = {"device.getCapabilities"}
        self.outcome_unknown = False

    def invoke(self, method, params, identity):
        if not self.lock.acquire(blocking=False):
            raise AdapterError("BUSY", "Another SDK request is running")
        mutating = method not in self.read_actions
        try:
            if mutating and self.outcome_unknown:
                raise AdapterError("BUSY", "Previous operation outcome is unknown; verify device first")
            result = self.remote.invoke(method, params, identity[0], identity[1],
                                        self.session_id, uuid.uuid4().hex)
            if method == "device.getCapabilities":
                result = dict(result, runtimeMode="remote")
                for capability in result.get("capabilities", []):
                    if (isinstance(capability, dict) and capability.get("available") is True
                            and capability.get("access") == "read"):
                        for action in capability.get("actions", []):
                            if isinstance(action, str):
                                self.read_actions.add(action)
            return result
        except AdapterError as error:
            if mutating and error.unresolved:
                self.outcome_unknown = True
            raise
        finally:
            self.lock.release()


def load_app(path):
    """读取可部署 App 清单，并校验浏览器目录发现需要的字段。"""
    try:
        value = json.loads((path / "app.json").read_text(encoding="utf-8"))
    except (OSError, UnicodeError, ValueError) as error:
        raise ValueError("App directory must contain a valid app.json") from error
    if not isinstance(value, dict):
        raise ValueError("app.json must contain an object")
    app_id = value.get("id")
    name = value.get("name")
    version = value.get("version")
    entry = value.get("entry")
    if (value.get("schemaVersion") != 1
            or not isinstance(app_id, str) or not APP_ID.fullmatch(app_id)
            or not isinstance(name, str) or not 0 < len(name) <= 80
            or not isinstance(version, str) or not 0 < len(version) <= 40
            or not isinstance(entry, str) or not entry.lower().endswith((".html", ".htm"))
            or entry.startswith("/") or "\\" in entry or ":" in entry
            or any(part in {"", ".", ".."} or part.startswith(".")
                   for part in entry.split("/"))):
        raise ValueError("app.json has invalid id, name, version, or entry")
    entry_path = path / entry
    current = path
    for part in entry.split("/"):
        current /= part
        if current.is_symlink():
            raise ValueError("App entry must not traverse a symbolic link")
    try:
        root = path.resolve(strict=True)
        resolved = entry_path.resolve(strict=True)
    except OSError as error:
        raise ValueError("App entry does not exist") from error
    if root not in resolved.parents or not resolved.is_file():
        raise ValueError("App entry is not a safe regular file")
    return {"id": app_id, "name": name, "version": version,
            "entry": entry, "directory": root}


def browser_path(root, app):
    """生成相对于回环静态根目录的同源绝对 URL。"""
    relative = app["directory"].relative_to(root) / app["entry"]
    return "/" + "/".join(quote(part, safe="") for part in relative.parts)


def discover_sibling_apps(root, launcher_id):
    """按 Runtime 的目录、dist 候选顺序发现可部署的同级 App。"""
    apps = []
    seen = {launcher_id}
    for child in sorted(root.iterdir(), key=lambda item: item.name.casefold()):
        if not child.is_dir() or child.is_symlink() or child.name.startswith("."):
            continue
        for candidate in (child, child / "dist"):
            if not candidate.is_dir() or candidate.is_symlink():
                continue
            try:
                app = load_app(candidate)
            except ValueError:
                continue
            if app["id"] in seen:
                break
            seen.add(app["id"])
            app["url"] = browser_path(root, app)
            apps.append(app)
            break
        if len(apps) >= 127:
            break
    return sorted(apps, key=lambda app: app["name"].casefold())


def catalog_script(apps):
    """生成可安全嵌入 HTML script 元素的 Launcher 目录。"""
    fields = ({name: app[name] for name in ("id", "name", "version", "entry", "url")}
              for app in apps)
    encoded = json.dumps(list(fields), ensure_ascii=False, separators=(",", ":"),
                         allow_nan=False)
    encoded = (encoded.replace("&", "\\u0026").replace("<", "\\u003c")
               .replace(">", "\\u003e").replace("\u2028", "\\u2028")
               .replace("\u2029", "\\u2029"))
    return ("<script data-pc-remote-catalog>window.WebLaunchApps="
            + encoded + ";</script>").encode("utf-8")


class DevServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, port, runtime, app_dir, serve_siblings):
        app_dir = app_dir.resolve()
        serve_root = app_dir.parent if serve_siblings else app_dir
        primary = load_app(app_dir)
        if serve_siblings and primary["id"] != "web-launch":
            raise ValueError("--serve-siblings is only supported for web-launch")
        apps = discover_sibling_apps(serve_root, primary["id"]) if serve_siblings else []
        runtime.remote.set_app_directories([primary] + apps)
        super().__init__(("127.0.0.1", port), Handler)
        self.runtime = runtime
        self.app_dir = app_dir
        self.serve_root = serve_root
        self.token = secrets.token_urlsafe(32)
        self.host = "127.0.0.1:%s" % self.server_port
        self.origin = "http://" + self.host
        self.start_path = (browser_path(self.serve_root, primary)
                           if serve_siblings else "/")
        self.identities = {runtime.primary_app[0]: runtime.primary_app}
        self.launcher_entry = None
        self.launcher_catalog_script = None
        if serve_siblings:
            self.identities.update({app["id"]: (app["id"], app["version"])
                                    for app in apps})
            self.launcher_entry = primary["directory"] / primary["entry"]
            self.launcher_catalog_script = catalog_script(apps)
            print("Launcher catalog: %d apps" % len(apps), flush=True)

    def identity(self, referer):
        if referer:
            value = urlsplit(referer)
            if value.scheme + "://" + value.netloc == self.origin:
                first = unquote(value.path).strip("/").split("/", 1)[0]
                if first in self.identities:
                    return self.identities[first]
        return self.runtime.primary_app

    def inject_launcher_catalog(self, file, body):
        """在 launcher-api.js 执行前注入本轮扫描出的浏览器目录。"""
        if file != self.launcher_entry or self.launcher_catalog_script is None:
            return body
        match = re.search(br"</head\s*>", body, flags=re.IGNORECASE)
        if match is None:
            raise ValueError("web-launch entry has no closing head element")
        return body[:match.start()] + self.launcher_catalog_script + body[match.start():]


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(90)

    def log_message(self, *_):
        pass

    def reply(self, status, body, content_type="application/json; charset=utf-8", headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        for name, value in (headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def json_reply(self, status, value):
        self.reply(status, json.dumps(value, separators=(",", ":"), allow_nan=False).encode())

    def trusted_host(self):
        return (self.headers.get_all("Host") == [self.server.host]
                and self.headers.get("Sec-Fetch-Site") != "cross-site")

    def static_file(self, path):
        relative = Path(path.lstrip("/"))
        if not relative.parts:
            relative = Path("index.html")
        if path.endswith("/") and path != "/":
            relative /= "index.html"
        if any(part.startswith(".") or part in {"..", ""} for part in relative.parts):
            return None
        current = self.server.serve_root
        for part in relative.parts:
            current /= part
            if current.is_symlink():
                return None
        try:
            resolved = current.resolve(strict=True)
        except OSError:
            return None
        if self.server.serve_root not in resolved.parents or not resolved.is_file():
            return None
        if resolved.suffix.lower() not in ALLOWED_SUFFIXES or resolved.stat().st_size > MAX_STATIC:
            return None
        return resolved

    def do_GET(self):
        if not self.trusted_host():
            return self.json_reply(403, {"error": "Loopback same-origin access only"})
        path = unquote(urlsplit(self.path).path)
        if path == "/session":
            return self.json_reply(200, {
                "token": self.server.token,
                "platform": sys.platform,
                "runtimeMode": "remote",
            })
        if path == "/" and self.server.start_path != "/":
            return self.reply(302, b"", headers={"Location": self.server.start_path})
        file = self.static_file(path)
        if file is None:
            return self.json_reply(404, {"error": "Not found"})
        try:
            body = file.read_bytes()
        except OSError:
            return self.json_reply(404, {"error": "Not found"})
        try:
            body = self.server.inject_launcher_catalog(file, body)
        except ValueError as error:
            return self.json_reply(500, {"error": str(error)})
        content_type = "application/javascript" if file.suffix == ".js" else mimetypes.guess_type(file)[0]
        self.reply(200, body, content_type or "application/octet-stream")

    def do_POST(self):
        if (not self.trusted_host() or self.path != "/rpc"
                or self.headers.get_all("Origin") != [self.server.origin]
                or not secrets.compare_digest(self.headers.get("X-SDK-Token", ""), self.server.token)
                or self.headers.get("Content-Type") != "application/json"
                or self.headers.get("Transfer-Encoding")):
            return self.json_reply(403, {"error": AdapterError(
                "PERMISSION_DENIED", "Invalid local SDK session").value()})
        try:
            lengths = self.headers.get_all("Content-Length") or []
            length = int(lengths[0]) if len(lengths) == 1 else 0
            if not 0 < length <= MAX_BODY:
                raise ValueError("Invalid request size")
            raw = self.rfile.read(length)
            request = json.loads(raw, parse_constant=lambda value: (_ for _ in ()).throw(ValueError(value)))
            if (not isinstance(request, dict) or set(request) != {"method", "params"}
                    or not isinstance(request["method"], str)
                    or not METHOD.fullmatch(request["method"])
                    or not isinstance(request["params"], dict)):
                raise ValueError("Invalid request")
            started = time.monotonic()
            identity = self.server.identity(self.headers.get("Referer"))
            result = self.server.runtime.invoke(request["method"], request["params"], identity)
            print("RPC %s OK %dms" % (request["method"], (time.monotonic() - started) * 1000),
                  flush=True)
            self.json_reply(200, {"result": result})
        except AdapterError as error:
            native = " nativeCode=%d" % error.native_code if type(error.native_code) is int else ""
            print("RPC failed: %s %s%s" % (error.code, error, native),
                  file=sys.stderr, flush=True)
            self.json_reply(200, {"error": error.value()})
        except (UnicodeError, ValueError, json.JSONDecodeError):
            self.json_reply(400, {"error": AdapterError(
                "INVALID_ARGUMENT", "Invalid local SDK request").value()})


def parse_remote(value):
    host, separator, port = value.rpartition(":")
    if not separator or not host:
        raise argparse.ArgumentTypeError("Remote endpoint must be HOST:PORT")
    try:
        number = int(port)
    except ValueError as error:
        raise argparse.ArgumentTypeError("Remote port must be an integer") from error
    if not 1 <= number <= 65535:
        raise argparse.ArgumentTypeError("Remote port must be in 1..65535")
    return host, number


def main():
    parser = argparse.ArgumentParser(description="Loopback Web App adapter for sdk-service PC Remote")
    parser.add_argument("--app-dir", type=Path, required=True)
    parser.add_argument("--remote", type=parse_remote, required=True, metavar="HOST:PORT")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--serve-siblings", action="store_true",
                        help="serve sibling apps for web-launch browser preview")
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("HTTP port must be in 0..65535")
    try:
        app = load_app(args.app_dir.resolve())
        app_id, version = app["id"], app["version"]
        remote = RemoteClient(*args.remote)
        runtime = AdapterRuntime(remote, (app_id, version))
        with DevServer(args.port, runtime, args.app_dir, args.serve_siblings) as server:
            print("PC Remote adapter: %s -> %s:%s" % ((app_id + " " + version), *args.remote), flush=True)
            print("Open " + server.origin + server.start_path, flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        return 130
    except (OSError, ValueError) as error:
        print("Adapter startup failed: %s" % error, file=sys.stderr)
        return 1
    finally:
        if "remote" in locals():
            remote.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
