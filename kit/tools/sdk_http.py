"""Same-origin loopback HTTP transport for local SDK fixtures and simulation."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import secrets
import sys
from urllib.parse import urlsplit

class RpcError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code



class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, content_type="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def json(self, status, value):
        self.reply(status, json.dumps(value, allow_nan=False).encode())

    def trusted_host(self):
        return self.headers.get_all("Host") == [self.server.host]

    def authorized(self):
        return (self.headers.get_all("Origin") == [self.server.origin]
                and secrets.compare_digest(
                    self.headers.get("X-SDK-Token", "").encode(), self.server.token.encode()))

    def do_GET(self):
        if not self.trusted_host():
            self.json(403, {"error": {"code": "PERMISSION_DENIED", "message": "无效 Host"}})
            return
        path = urlsplit(self.path).path
        if path == "/session":
            if self.headers.get("Origin", self.server.origin) != self.server.origin:
                self.json(403, {"error": {"code": "PERMISSION_DENIED", "message": "无效来源"}})
                return
            # 公共 SDK 当前只接受 mock 和 remote 握手。能力响应单独公告 sim。
            self.json(200, {"token": self.server.token, "runtimeMode": "mock", "platform": sys.platform})
        elif path == "/sim/state" and self.server.simulation is not None:
            # 只读诊断同源，拒绝来自其他 Origin 的显式请求。
            if self.headers.get("Origin", self.server.origin) != self.server.origin:
                self.json(403, {"error": {"code": "PERMISSION_DENIED", "message": "无效来源"}})
            else:
                self.json(200, self.server.simulation.read())
        elif path == "/favicon.ico":
            self.reply(204, b"")
        else:
            name = self.server.entry if path == "/" else path.removeprefix("/")
            if name in self.server.assets:
                content_type = mimetypes.guess_type(name)[0] or "application/octet-stream"
                self.reply(200, self.server.assets[name], content_type)
            else:
                self.json(404, {"error": {"code": "NOT_SUPPORTED", "message": "路径不存在"}})

    def do_POST(self):
        method = None
        try:
            if not self.trusted_host() or not self.authorized():
                self.json(403, {"error": {"code": "PERMISSION_DENIED", "message": "无效会话"}})
                return
            if self.path != "/rpc" and not (self.path == "/sim/reset" and self.server.simulation is not None):
                raise RpcError("NOT_SUPPORTED", "路径不存在")
            lengths = self.headers.get_all("Content-Length") or []
            if (len(lengths) != 1 or self.headers.get("Transfer-Encoding")
                    or self.headers.get("Content-Type") != "application/json"):
                raise ValueError("无效请求头")
            size = int(lengths[0])
            if not 0 < size <= 8192:
                raise ValueError("无效请求长度")
            request = json.loads(self.rfile.read(size))
            if self.path == "/sim/reset":
                if "arm.motion" not in self.server.permissions:
                    raise RpcError("PERMISSION_DENIED", "App 未声明 arm.motion")
                if request != {}:
                    raise ValueError("重置只接受空对象")
                method = "sim.reset"
                result = self.server.simulation.command("reset")
            else:
                if (not isinstance(request, dict) or set(request) != {"method", "params"}
                        or not isinstance(request["method"], str) or not isinstance(request["params"], dict)):
                    raise ValueError("无效 RPC 参数")
                method = request["method"] if request["method"] in self.server.methods else "unknown"
                result = self.server.rpc(request["method"], request["params"])
            self.record_rpc(method, "ok")
            self.json(200, {"result": result})
        except RpcError as error:
            self.record_rpc(method, error.code)
            self.json(200, {"error": {"code": error.code, "message": str(error)}})
        except (ValueError, UnicodeError) as error:
            self.record_rpc(method, "INVALID_ARGUMENT")
            self.json(400, {"error": {"code": "INVALID_ARGUMENT", "message": str(error)}})

    def record_rpc(self, method, code):
        if self.server.run_log:
            self.server.run_log.record(f"{self.server.mode}.rpc", method=method, code=code)


def serve_app(assets, entry, permissions, port, rpc, methods, *, simulation=None, run_log=None, mode="mock"):
    """为已校验 App 的文件和权限创建独立会话。调用方负责启动和关闭服务。"""
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.host = f"127.0.0.1:{server.server_port}"
    server.origin = f"http://{server.host}"
    server.simulation = simulation
    server.permissions = frozenset(permissions)
    server.rpc = rpc
    server.methods = methods
    server.mode = mode
    server.entry = entry
    server.assets = assets
    server.token = secrets.token_hex(32)
    server.run_log = run_log
    return server
