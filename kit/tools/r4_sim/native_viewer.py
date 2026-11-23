"""在原生窗口播放仿真快照。Viewer 使用独立的 MuJoCo 数据。"""
from threading import Lock
from time import sleep

import mujoco
from mujoco import viewer

from .scene import RELATIVE_SCENE, check_layout, load_render_model


class NativeViewer:
    """仿真线程发布位姿，窗口线程将最新位姿应用到渲染数据。"""

    def __init__(self, root, scene_path=RELATIVE_SCENE):
        self.model = load_render_model(root, scene_path)
        self.data = mujoco.MjData(self.model)
        self.lock = Lock()
        self.frame = None

    def capture(self, data):
        """从当前物理步复制显示所需的数据。此方法由物理线程调用。"""
        frame = (data.time, data.qpos.copy(), data.mocap_pos.copy(), data.mocap_quat.copy())
        with self.lock:
            if self.frame is None:
                check_layout(data.model, self.model)
            self.frame = frame

    def render(self, window):
        """更新渲染副本并同步原生窗口。"""
        with self.lock:
            frame = self.frame
        if frame is not None:
            with window.lock():
                time, positions, mocap_positions, mocap_orientations = frame
                self.data.time = time
                self.data.qpos[:] = positions
                self.data.mocap_pos[:] = mocap_positions
                self.data.mocap_quat[:] = mocap_orientations
        window.sync(state_only=True)

    def run(self):
        """打开原生窗口并同步快照，直到窗口关闭或启动失败。"""
        with viewer.launch_passive(self.model, self.data, show_left_ui=False,
                                   show_right_ui=False) as window:
            with window.lock():
                mujoco.mjv_defaultFreeCamera(self.model, window.cam)
            print("MuJoCo 3D Viewer 已打开", flush=True)
            while window.is_running():
                self.render(window)
                sleep(1 / 60)
