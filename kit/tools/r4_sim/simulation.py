"""串行执行仿真命令并发布只读快照。HTTP 线程不访问 MuJoCo 数据。"""
from concurrent.futures import ThreadPoolExecutor
from time import monotonic, sleep
from threading import Lock

from .motion import Motion, MotionError, PIECE, SOURCE, TARGET
from .scene import RELATIVE_SCENE, load_assets


class Simulation:
    def __init__(self, root, viewer=None, *, scene_path=RELATIVE_SCENE):
        self.viewer = viewer
        self.lock = Lock()
        self.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="r4-physics")
        self.busy = False
        self.epoch = 0
        self.sequence = 0
        try:
            self.executor.submit(self.initialize, root, scene_path).result()
        except Exception:
            self.close()
            raise

    def initialize(self, root, scene_path):
        self.scene, self.digest = load_assets(root, scene_path)
        self.motion = Motion(root, self.scene, self.step)
        self.reset()

    def reset(self):
        self.motion.reset_fixture()
        self.held = None
        self.state = "Ready"
        self.epoch += 1
        self.sequence = 0
        self.last_result = None
        self.publish()
        return {"sceneEpoch": self.epoch}

    def step(self):
        if monotonic() > self.deadline:
            raise MotionError("TIMEOUT", "本次动作超过仿真执行时限")
        self.scene.step()
        self.sequence += 1
        if self.sequence % 10 == 0:
            if self.viewer is not None:
                remaining = self.playback_start + self.scene.data.time - monotonic()
                if remaining > 0:
                    sleep(remaining)
            self.publish()

    def publish(self):
        scene = self.scene
        if self.viewer is not None:
            self.viewer.capture(scene.data)
        tool = scene.data.site_xpos[scene.suction_site].tolist()
        pieces = scene.piece_positions()
        snapshot = {
            "sceneEpoch": self.epoch, "step": self.sequence, "seconds": scene.data.time,
            "state": self.state, "held": self.held, "tool": tool,
            "joints": scene.positions.tolist(), "pieces": pieces,
            "fixture": {"source": SOURCE, "target": TARGET, "piece": PIECE,
                        "pieceCell": self.motion.cell(pieces[PIECE][:2]),
                        "sourceOccupied": self.motion.piece_at(SOURCE) == PIECE},
            "position": self.motion.cell(tool[:2]), "lastResult": self.last_result,
        }
        with self.lock:
            self.snapshot = snapshot

    def read(self):
        with self.lock:
            return self.snapshot

    def command(self, method, cell=None):
        with self.lock:
            if self.busy:
                raise MotionError("BUSY", "已有仿真动作在途")
            self.busy = True
            pending = self.executor.submit(self.execute, method, cell)
        return pending.result()

    def execute(self, method, cell):
        try:
            if method == "reset":
                return self.reset()
            if self.state == "Fault":
                raise MotionError("UNAVAILABLE", "请重置故障场景")
            required = "Holding" if method == "place" else "Ready"
            if self.state != required:
                raise MotionError("INVALID_ARGUMENT", f"{method} 要求状态 {required}")
            target = self.motion.target(cell) if cell is not None else None
            piece = self.motion.piece_at(cell) if method in ("pick", "place") else None
            if method == "pick" and not piece:
                raise MotionError("INVALID_ARGUMENT", "起点没有唯一可取的棋子")
            if method == "place" and piece:
                raise MotionError("INVALID_ARGUMENT", "目标格已有棋子")
            started = monotonic()
            self.deadline = started + self.motion.config.command_timeout_s
            if self.viewer is not None:
                self.playback_start = started - self.scene.data.time
            return self.perform(method, cell, target, piece)
        finally:
            with self.lock:
                self.busy = False

    def perform(self, method, cell, target, piece):
        self.state = {"home": "Homing", "move": "Moving", "pick": "Picking",
                      "place": "Placing"}[method]
        self.publish()
        try:
            if method == "home":
                self.motion.do_home()
            elif method == "move":
                self.motion.lift()
                self.motion.segment(target)
            elif method == "pick":
                if not self.motion.pick(piece, target):
                    self.state = "Ready"
                    raise MotionError("DEVICE_ERROR", "空吸，已回升")
                self.held = piece
            else:
                self.motion.place(self.held, cell, target)
                self.held = None
            self.state = "Holding" if self.held else "Ready"
            self.last_result = {"action": method, "completed": True}
            x, y = self.motion.cell(self.scene.data.site_xpos[self.scene.suction_site, :2])
            return {"completed": True, "position": {"frame": "board", "unit": "grid",
                                                    "x": x, "y": y}}
        except Exception as error:
            if self.state != "Ready":
                self.state = "Fault"
            self.held = next((name for name, (_, _, weld, _) in self.scene.pieces.items()
                              if self.scene.data.eq_active[weld]), None)
            code = error.code if isinstance(error, MotionError) else "DEVICE_ERROR"
            self.last_result = {"action": method, "completed": False, "code": code}
            raise MotionError(code, str(error)) from error
        finally:
            self.publish()

    def close(self):
        self.executor.shutdown(wait=True)
