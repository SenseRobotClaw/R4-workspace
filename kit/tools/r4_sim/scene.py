"""加载经过摘要校验的 robot_sim 资产，并管理仿真世界。"""
import json
from hashlib import sha256
from pathlib import Path
from xml.etree import ElementTree

import mujoco
import numpy as np

RELATIVE_SCENE = Path("ros2_ws/src/r4_description/mjcf/portable_table_staging.xml")
DETAILED_SCENE = RELATIVE_SCENE.with_name("detailed_table_staging.xml")
ASSET_PATHS = (
    RELATIVE_SCENE,
    *(Path("ros2_ws/src/r4_motion/config") / name for name in
      ("board_grid.yaml", "kinematics.yaml", "runtime.yaml")),
    *(Path("ros2_ws/src/r4_motion/r4_motion") / name for name in
      ("board_grid.py", "runtime_config.py", "scara_kinematics.py")),
)
JOINTS = ("joint_1", "joint_2", "tool_slide_joint")


def verify_scene(root, scene_path, *, physics=False):
    """校验场景及其直接引用的资产，物理端同时校验运动配置。"""
    if scene_path not in (RELATIVE_SCENE, DETAILED_SCENE):
        raise ValueError("未知桌面仿真场景")
    manifest = json.loads(Path(__file__).with_name("assets.json").read_text())
    path = root / scene_path

    def verify(relative_path):
        if sha256((root / relative_path).read_bytes()).hexdigest() != manifest.get(str(relative_path)):
            raise ValueError(f"robot_sim 资产与锁定版本不一致：{relative_path}")

    verify(scene_path)
    for element in ElementTree.parse(path).iter():
        if "file" in element.attrib:
            verify(scene_path.parent / element.attrib["file"])
    if physics:
        for relative_path in ASSET_PATHS[1:]:
            verify(relative_path)
    return path, manifest[str(scene_path)]


def load_assets(root, scene_path=RELATIVE_SCENE):
    path, digest = verify_scene(root, scene_path, physics=True)
    return Scene(path), digest


def load_render_model(root, scene_path=RELATIVE_SCENE):
    path, _ = verify_scene(root, scene_path)
    return mujoco.MjModel.from_xml_path(str(path))


def check_layout(physical, visual):
    """确认渲染副本可接收物理场景的状态数组。"""
    for kind, count in (("joint", "njnt"), ("body", "nbody")):
        names = lambda model: [getattr(model, kind)(i).name
                               for i in range(getattr(model, count))]
        if names(physical) != names(visual):
            raise ValueError(f"物理与渲染场景的 {kind} 顺序不同")
    for name in ("nq", "nv", "nmocap", "jnt_qposadr", "jnt_type", "body_mocapid"):
        if not np.array_equal(getattr(physical, name), getattr(visual, name)):
            raise ValueError(f"物理与渲染场景的 {name} 不一致")



class Scene:
    """沙盒场景。只允许仿真控制循环访问实例的可变状态。"""

    def __init__(self, path):
        self.model = mujoco.MjModel.from_xml_path(str(path))
        self.data = mujoco.MjData(self.model)
        self.joints = [int(self.model.joint(name).qposadr[0]) for name in JOINTS]
        self.dofs = [int(self.model.joint(name).dofadr[0]) for name in JOINTS]
        self.axes = [self.model.actuator(name).id for name in JOINTS]
        self.suction_site = self.model.site("suction_contact_center").id
        self.suction_geom = self.model.geom("suction_contact_collision").id
        self.board_geom = self.model.geom("board_collision").id
        self.pieces = {}
        for weld_id in range(self.model.neq):
            weld = self.model.equality(weld_id)
            if weld.name.startswith("suction_weld_"):
                name = weld.name.removeprefix("suction_weld_")
                self.pieces[name] = (
                    self.model.body(name).id,
                    self.model.geom(f"{name}_collision").id,
                    weld_id,
                    self.model.equality(f"board_hold_weld_{name}").id,
                )
        if len(self.pieces) != 32 or self.model.nu != 3:
            raise ValueError("场景缺少棋子或三轴执行器")
        self.initial_equalities = self.model.eq_data.copy()
        self.reset()

    def reset(self):
        self.model.eq_data[:] = self.initial_equalities
        mujoco.mj_resetData(self.model, self.data)
        mujoco.mj_forward(self.model, self.data)

    @property
    def positions(self):
        return self.data.qpos[self.joints]

    def step(self):
        mujoco.mj_step(self.model, self.data)
        if not (np.isfinite(self.data.qpos).all() and np.isfinite(self.data.qvel).all()):
            raise RuntimeError("MuJoCo 状态包含非有限数值")

    def contact(self, a, b):
        return any({int(c.geom1), int(c.geom2)} == {a, b} for c in self.data.contact)

    def weld_at_current_pose(self, eq, parent, child):
        """将过渡后的相对位姿写入约束，避免沿用资产的初始锚点。"""
        data = self.data
        target = self.model.eq_data[eq]
        target[:3] = 0
        target[3:6] = data.xmat[parent].reshape(3, 3).T @ (data.xpos[child] - data.xpos[parent])
        inverse = np.zeros(4)
        mujoco.mju_negQuat(inverse, data.xquat[parent])
        mujoco.mju_mulQuat(target[6:10], inverse, data.xquat[child])
        data.eq_active[eq] = True
        mujoco.mj_forward(self.model, data)

    def piece_positions(self):
        return {name: self.data.xpos[piece[0]].tolist() for name, piece in self.pieces.items()}
