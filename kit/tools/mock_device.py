"""Deterministic, process-local SDK fixtures. No hardware or external services."""
import sys
from threading import Lock

from sdk_http import RpcError, serve_app

FAILURES = {"PERMISSION_DENIED", "BUSY", "TIMEOUT", "UNAVAILABLE"}
FIXTURES = {
    "camera.getStatus": {"state": "closed", "previewing": False},
    "audio.getStatus": {"state": "idle"},
    "tts.speak": {"completed": True},
    "system.getVersions": {"runtime": "mock", "service": "mock", "plugins": {}},
    "game.list": {"games": [{"game": "chess", "positionFormats": ["fen"]}]},
    "display.getInfo": {"logicalWidth": 1280, "logicalHeight": 720,
                        "safeArea": dict.fromkeys(("top", "right", "bottom", "left"), 0)},
}
STORAGE = {"storage.getRecord", "storage.putRecord"}
METHODS = {"device.getCapabilities", *FIXTURES, *STORAGE}


class MockDevice:
    def __init__(self, catalog, permissions, fault=None):
        self.catalog = catalog
        self.permissions = frozenset(permissions)
        self.records = {}
        self.lock = Lock()
        self.fault = None
        if fault:
            method, separator, code = fault.partition(":")
            if not separator or method not in METHODS or code not in FAILURES:
                raise ValueError("Mock 故障格式为 已支持方法:PERMISSION_DENIED|BUSY|TIMEOUT|UNAVAILABLE")
            self.fault = (method, code)

    def permission(self, method):
        if method == "device.getCapabilities":
            return "device.read"
        if method == "display.getInfo":
            return "display.read"
        return self.catalog[method]["permission"]

    def invoke(self, method, params):
        if method not in METHODS:
            raise RpcError("NOT_SUPPORTED", "Mock 未实现此方法")
        if self.permission(method) not in self.permissions:
            raise RpcError("PERMISSION_DENIED", "App 未声明对应权限")
        if self.fault and self.fault[0] == method:
            raise RpcError(self.fault[1], "Mock 注入的故障")
        if method == "device.getCapabilities":
            return {"runtimeMode": "mock", "platform": sys.platform, "capabilities": [
                {"name": self.catalog[name].get("capability") or
                 {"device.getCapabilities": "device.info", "display.getInfo": "display.info"}.get(name, name),
                 "available": self.permission(name) in self.permissions, "actions": [name],
                 "options": self.catalog[name].get("options", {})}
                for name in sorted(METHODS)
            ]}
        if method == "tts.speak" and not isinstance(params.get("text"), str):
            raise RpcError("INVALID_ARGUMENT", "Mock TTS 需要 text")
        if method not in STORAGE:
            return FIXTURES[method]
        key = params.get("key")
        if not isinstance(key, str) or not key or len(key) > 128:
            raise RpcError("INVALID_ARGUMENT", "Mock 记录键无效")
        with self.lock:
            revision, value = self.records.get(key, (0, None))
            if method == "storage.getRecord":
                return ({"found": True, "revision": revision, "value": value} if revision
                        else {"found": False, "revision": 0})
            expected = params.get("expectedRevision")
            if type(expected) is not int or expected != revision:
                raise RpcError("BUSY", "Mock 记录版本冲突")
            if "value" not in params:
                raise RpcError("INVALID_ARGUMENT", "Mock 记录需要 value")
            self.records[key] = (revision + 1, params["value"])
            return {"revision": revision + 1}


def run(app, files, catalog, port, fault, run_log):
    mock = MockDevice(catalog, app["permissions"], fault)
    with serve_app(files, app["entry"], app["permissions"], port, mock.invoke, METHODS,
                   run_log=run_log) as server:
        print(f"Mock 预览地址 {server.origin}/ · 本机测试，不连接设备", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
