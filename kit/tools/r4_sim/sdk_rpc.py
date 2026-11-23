"""将公开 DeviceSdk 方法映射到桌面仿真命令。"""
import sys

from .motion import MotionError

METHODS = {
    "device.getCapabilities": ("device.capabilities", "device.read"),
    "arm.getStatus": ("arm.status", "device.read"),
    "arm.home": ("arm.home", "arm.motion"),
    "arm.moveTo": ("arm.move", "arm.motion"),
}

BOARD_MODE = 0
BOARD_LIMITS = (8, 9)
MOVE_ACTIONS = ("move", "pick", "place")
DEFAULT_SPEED = 0
MOVE_SPEEDS = (DEFAULT_SPEED, 2)
MOVE_OPTIONS = {"frames": ["board"], "unit": "grid", "coordinatePolicy": "finite-raw",
                "speeds": list(MOVE_SPEEDS), "defaultSpeed": DEFAULT_SPEED,
                "actions": list(MOVE_ACTIONS)}

def invoke(simulation, permissions, method, params):
    if method not in METHODS:
        raise MotionError("NOT_SUPPORTED", "该方法未在桌面仿真实现")
    if METHODS[method][1] not in permissions:
        raise MotionError("PERMISSION_DENIED", "App 未声明对应权限")
    if method != "arm.moveTo" and params:
        raise MotionError("INVALID_ARGUMENT", "首版要求空参数对象")
    if method == "device.getCapabilities":
        return {"sdkVersion": "1.0", "platform": sys.platform, "runtimeMode": "sim",
                "capabilities": [
                    {"name": capability, "permission": permission, "available": True,
                     "simulated": True, "actions": [action],
                     **({"options": MOVE_OPTIONS} if action == "arm.moveTo" else {})}
                    for action, (capability, permission) in METHODS.items() if permission in permissions
                ]}
    if method == "arm.getStatus":
        snapshot = simulation.read()
        x, y = snapshot["position"]
        state = {"Ready": "idle", "Holding": "idle", "Fault": "error"}.get(snapshot["state"], "moving")
        return {"connected": True, "state": state,
                "board": {"mode": BOARD_MODE, "xMin": 0, "xMax": BOARD_LIMITS[0],
                          "yMin": 0, "yMax": BOARD_LIMITS[1]},
                "position": {"frame": "board", "unit": "grid", "x": x, "y": y}}
    if method == "arm.home":
        return simulation.command("home")
    return move(simulation, params)


def move(simulation, params):
    """校验公共棋盘请求，并在物理线程串行执行已支持的动作。"""
    speed = params.get("speed", DEFAULT_SPEED)
    if (set(params) - {"frame", "boardMode", "x", "y", "action", "speed"}
            or params.get("frame") != "board"
            or type(params.get("boardMode")) is not int or params["boardMode"] != BOARD_MODE
            or type(speed) is not int or speed not in MOVE_SPEEDS
            or params.get("action") not in MOVE_ACTIONS):
        raise MotionError("INVALID_ARGUMENT", "请求超出仿真公告的棋盘、动作或速度范围")
    cell = (params.get("x"), params.get("y"))
    for value, limit in zip(cell, BOARD_LIMITS):
        if type(value) not in (int, float) or not 0 <= value <= limit:
            raise MotionError("INVALID_ARGUMENT", "坐标超出棋盘范围")
    return simulation.command(params["action"], cell)
