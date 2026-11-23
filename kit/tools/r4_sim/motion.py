"""复用 robot_sim 的 SCARA 几何，执行仿真轨迹与吸放。"""
from math import ceil, sqrt
import sys

import mujoco
import numpy as np

SOURCE = (1, 2)
TARGET = (2, 4)
PIECE = "black_cannon_1"
# 2 mm 落格容差小于半格距。50 ms 的稳定窗口用于桌面原型验收。
CELL_TOLERANCE_M = 0.002
STABLE_SECONDS = 0.05


class MotionError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


class Motion:
    """在仿真循环中操作场景。输入格点，副作用为三轴运动及棋子约束变化。"""

    def __init__(self, root, scene, step):
        config = root / "ros2_ws/src/r4_motion/config"
        # 这三个通过摘要校验的模块只依赖 Python 和 PyYAML。
        sys.path.insert(0, str(config.parent))
        try:
            from r4_motion.board_grid import load_board_grid
            from r4_motion.runtime_config import load_runtime_config
            from r4_motion.scara_kinematics import load_scara_geometry
        finally:
            sys.path.pop(0)
        self.grid = load_board_grid(config / "board_grid.yaml")
        self.config = load_runtime_config(config / "runtime.yaml")
        self.geometry = load_scara_geometry(config / "kinematics.yaml", self.config)
        self.scene = scene
        self.step = step
        self.tool = scene.model.body("tool_slide").id
        self.board = scene.model.body("board").id
        self.axes = tuple(self.config.by_name[name] for name in
                          ("joint_1", "joint_2", "tool_slide_joint"))
        self.home = np.array([joint.home for joint in self.axes])
        self.limits = np.array([joint.position_tolerance for joint in self.axes])

    def world(self, cell):
        x, y = cell
        gx, gy, z = self.grid.point_xyz_m(1, 1)
        return np.array([gx + x * self.grid.file_pitch_m, gy + y * self.grid.rank_pitch_m, z])

    def cell(self, xy):
        origin = self.world((0, 0))
        return ((xy[0] - origin[0]) / self.grid.file_pitch_m,
                (xy[1] - origin[1]) / self.grid.rank_pitch_m)

    def reset_fixture(self):
        scene = self.scene
        scene.reset()
        # 原场景为备子区布局。只在重置时把测试棋子放到已知起点。
        body, geom, _, hold = scene.pieces[PIECE]
        joint = int(scene.model.body_jntadr[body])
        qpos = int(scene.model.jnt_qposadr[joint])
        scene.data.qpos[qpos:qpos + 3] = self.world(SOURCE)
        scene.data.qpos[qpos + 3:qpos + 7] = [1, 0, 0, 0]
        scene.data.qpos[qpos + 2] += scene.model.geom_size[geom, 1] - scene.model.geom_pos[geom, 2]
        mujoco.mj_forward(scene.model, scene.data)
        scene.weld_at_current_pose(hold, self.board, body)

    def piece_at(self, cell):
        target = self.world(cell)
        pieces = [name for name, (body, _, _, hold) in self.scene.pieces.items()
                  if self.scene.data.eq_active[hold]
                  and np.linalg.norm(self.scene.data.xpos[body, :2] - target[:2]) <= CELL_TOLERANCE_M]
        return pieces[0] if len(pieces) == 1 else None

    def target(self, cell):
        point = self.world(cell)
        selected = self.geometry.inverse(*point[:2], reference_rad=tuple(self.scene.positions[:2])).selected
        if selected is None:
            raise MotionError("INVALID_ARGUMENT", "目标超出仿真关节工作区")
        return np.array([selected.joint1_rad, selected.joint2_rad, self.home[2]])

    def segment(self, target, contact=None):
        """用三次曲线限制速度和加速度，收到稳定或接触证据才结束。"""
        scene = self.scene
        start = scene.positions
        diff = target - start
        dt = scene.model.opt.timestep
        seconds = max(STABLE_SECONDS, *(max(1.5 * abs(delta) / axis.max_velocity,
                      sqrt(6 * abs(delta) / axis.max_acceleration))
                      for delta, axis in zip(diff, self.axes)))
        steps = ceil(seconds / dt)
        stable = 0
        for index in range(1, steps + ceil(2 / dt) + 1):
            t = min(1, index / steps)
            scene.data.ctrl[scene.axes] = start + diff * (t * t * (3 - 2 * t))
            self.step()
            if contact and contact():
                return True
            settled = (np.all(np.abs(scene.positions - target) <= self.limits)
                       and np.all(np.abs(scene.data.qvel[scene.dofs]) * STABLE_SECONDS <= self.limits))
            stable = stable + 1 if t == 1 and settled else 0
            if stable * dt >= STABLE_SECONDS:
                return False
        raise MotionError("TIMEOUT", "关节未在动作时限内稳定")

    def lift(self):
        q = self.scene.positions
        q[2] = self.home[2]
        self.segment(q)

    def do_home(self):
        self.lift()
        self.segment(self.home)

    def descend(self, z, margin, contact):
        scene = self.scene
        q = scene.positions
        q[2] += scene.data.site_xpos[scene.suction_site, 2] - z + margin
        if not self.axes[2].lower <= q[2] <= self.axes[2].upper:
            raise MotionError("DEVICE_ERROR", "吸盘接触高度超出仿真行程")
        return self.segment(q, contact)

    def pick(self, name, target):
        scene = self.scene
        body, geom, weld, hold = scene.pieces[name]
        self.lift()
        self.segment(target)
        top = scene.data.geom_xpos[geom] + (
            scene.data.geom_xmat[geom].reshape(3, 3)[:, 2] * scene.model.geom_size[geom, 1]
        )

        def capture_contact():
            delta = scene.data.site_xpos[scene.suction_site] - top
            radius = scene.model.geom_size[geom, 0] - scene.model.geom_size[scene.suction_geom, 0]
            return (scene.contact(scene.suction_geom, geom) and abs(delta[2]) <= 0.001
                    and np.linalg.norm(delta[:2]) <= radius)

        if not self.descend(top[2], self.config.coordinate_pick_contact_search_m, capture_contact):
            self.lift()
            return False
        joint = int(scene.model.body_jntadr[body])
        pos = int(scene.model.jnt_qposadr[joint])
        vel = int(scene.model.jnt_dofadr[joint])
        scene.data.eq_active[hold] = False
        scene.data.qpos[pos:pos + 3] += scene.data.site_xpos[scene.suction_site] - top
        scene.data.qvel[vel:vel + 6] = 0
        mujoco.mj_forward(scene.model, scene.data)
        scene.weld_at_current_pose(weld, self.tool, body)
        self.lift()
        if self.piece_at(self.cell(top[:2])) or scene.data.geom_xpos[geom, 2] <= top[2]:
            raise MotionError("DEVICE_ERROR", "棋子未随吸盘提起")
        return True

    def place(self, name, cell, target):
        scene = self.scene
        body, geom, weld, hold = scene.pieces[name]
        self.segment(target)
        surface = self.world(cell)[2]
        height = 2 * scene.model.geom_size[geom, 1]
        if not self.descend(surface + height, self.config.grid_place_contact_search_m,
                            lambda: scene.contact(scene.board_geom, geom)):
            raise MotionError("DEVICE_ERROR", "落子时未确认棋盘接触")
        point = scene.data.geom_xpos[geom].copy()
        if np.linalg.norm(point[:2] - self.world(cell)[:2]) > CELL_TOLERANCE_M:
            raise MotionError("DEVICE_ERROR", "接触位置偏离目标格")
        joint = int(scene.model.body_jntadr[body])
        pos = int(scene.model.jnt_qposadr[joint])
        vel = int(scene.model.jnt_dofadr[joint])
        scene.data.eq_active[weld] = False
        # 沿用 robot_sim 的棋盘支撑约束，消除接触搜索留下的 Z 穿透。
        scene.data.qpos[pos + 2] += surface + height / 2 - point[2]
        scene.data.qvel[vel:vel + 6] = 0
        mujoco.mj_forward(scene.model, scene.data)
        scene.weld_at_current_pose(hold, self.board, body)
        self.lift()
        if self.piece_at(cell) != name:
            raise MotionError("DEVICE_ERROR", "未在目标格确认释放的棋子")
