"""Side-effect-free planar FK/IK for the simulation-only R4 R4 CAD chain."""

from dataclasses import dataclass
from math import atan2, cos, hypot, isfinite, pi, sin, sqrt
from pathlib import Path
from typing import Optional

import yaml

from .board_grid import R4BoardGrid
from .runtime_config import R4RuntimeConfig


_GEOMETRY_TOLERANCE_M = 1e-12
_ANGLE_TOLERANCE_RAD = 1e-12
_TWO_PI = 2.0 * pi


class R4ScaraKinematicsError(ValueError):
    """The R4 CAD geometry or an FK/IK request is invalid."""


@dataclass(frozen=True)
class R4ScaraCandidate:
    """One analytic elbow branch after selecting its nearest 2-pi equivalent."""

    branch: str
    joint1_rad: float
    joint2_rad: float
    within_joint_limits: bool


@dataclass(frozen=True)
class R4ScaraIKResult:
    """Geometric candidates, limit filtering, and deterministic final choice."""

    target_xy_m: tuple[float, float]
    geometric_reachable: bool
    singular: bool
    candidates: tuple[R4ScaraCandidate, ...]
    selected: Optional[R4ScaraCandidate]
    reason: str


@dataclass(frozen=True)
class R4BoardReachabilityRecord:
    """One nominal board point with collision deliberately kept independent."""

    file: int
    rank: int
    target_xyz_m: tuple[float, float, float]
    geometric_reachable: bool
    candidates: tuple[R4ScaraCandidate, ...]
    limit_reachable: bool
    selected_branch: Optional[str]
    selected_joint_positions_rad: Optional[tuple[float, float]]
    reason: str
    collision_proxy_status: str


@dataclass(frozen=True)
class R4ScaraGeometry:
    """Audited R4 planar chain in the ``board`` frame, using metres/radians."""

    joint1_origin_xy_m: tuple[float, float]
    link1_length_m: float
    link2_length_m: float
    link1_zero_heading_rad: float
    link2_zero_heading_rad: float
    tcp_planar_offset_xy_m: tuple[float, float]
    joint1_limits_rad: tuple[float, float]
    joint2_limits_rad: tuple[float, float]
    joint_home_rad: tuple[float, float]
    source_status: str = "cad_derived_simulation_only"

    @property
    def relative_elbow_zero_rad(self) -> float:
        return self.link2_zero_heading_rad - self.link1_zero_heading_rad

    def forward(self, joint1_rad: float, joint2_rad: float) -> tuple[float, float]:
        """Return the vertical slide-axis centre in the board plane."""
        q1 = _finite(joint1_rad, "joint_1")
        q2 = _finite(joint2_rad, "joint_2")
        _require_in_limits(q1, self.joint1_limits_rad, "joint_1")
        _require_in_limits(q2, self.joint2_limits_rad, "joint_2")
        heading1 = q1 + self.link1_zero_heading_rad
        heading2 = q1 + q2 + self.link2_zero_heading_rad
        return (
            self.joint1_origin_xy_m[0]
            + self.link1_length_m * cos(heading1)
            + self.link2_length_m * cos(heading2)
            + self.tcp_planar_offset_xy_m[0],
            self.joint1_origin_xy_m[1]
            + self.link1_length_m * sin(heading1)
            + self.link2_length_m * sin(heading2)
            + self.tcp_planar_offset_xy_m[1],
        )

    def inverse(
        self,
        target_x_m: float,
        target_y_m: float,
        *,
        reference_rad: Optional[tuple[float, float]] = None,
    ) -> R4ScaraIKResult:
        """Solve both analytic branches, filter limits, then choose nearest reference."""
        target = (_finite(target_x_m, "target_x_m"), _finite(target_y_m, "target_y_m"))
        reference = self.joint_home_rad if reference_rad is None else _finite_pair(
            reference_rad, "reference_rad"
        )
        x = target[0] - self.joint1_origin_xy_m[0] - self.tcp_planar_offset_xy_m[0]
        y = target[1] - self.joint1_origin_xy_m[1] - self.tcp_planar_offset_xy_m[1]
        cosine_elbow = (
            x * x + y * y - self.link1_length_m**2 - self.link2_length_m**2
        ) / (2.0 * self.link1_length_m * self.link2_length_m)
        if cosine_elbow < -1.0 - _ANGLE_TOLERANCE_RAD or cosine_elbow > 1.0 + _ANGLE_TOLERANCE_RAD:
            return R4ScaraIKResult(target, False, False, (), None, "geometric_unreachable")

        cosine_elbow = min(1.0, max(-1.0, cosine_elbow))
        singular = abs(abs(cosine_elbow) - 1.0) <= _ANGLE_TOLERANCE_RAD
        sine_magnitude = (
            0.0
            if singular
            else sqrt(max(0.0, 1.0 - cosine_elbow * cosine_elbow))
        )
        signed_sines = (sine_magnitude,) if singular else (sine_magnitude, -sine_magnitude)
        branches = ("singular",) if singular else ("positive_sine", "negative_sine")
        candidates = []
        for branch, signed_sine in zip(branches, signed_sines):
            effective_elbow = atan2(signed_sine, cosine_elbow)
            effective_shoulder = atan2(y, x) - atan2(
                self.link2_length_m * signed_sine,
                self.link1_length_m + self.link2_length_m * cosine_elbow,
            )
            raw_q1 = effective_shoulder - self.link1_zero_heading_rad
            raw_q2 = effective_elbow - self.relative_elbow_zero_rad
            q1, q1_valid = _nearest_equivalent(raw_q1, self.joint1_limits_rad, reference[0])
            q2, q2_valid = _nearest_equivalent(raw_q2, self.joint2_limits_rad, reference[1])
            candidates.append(R4ScaraCandidate(branch, q1, q2, q1_valid and q2_valid))

        valid = [candidate for candidate in candidates if candidate.within_joint_limits]
        selected = min(
            valid,
            key=lambda item: (
                (item.joint1_rad - reference[0]) ** 2 + (item.joint2_rad - reference[1]) ** 2,
                item.branch,
            ),
            default=None,
        )
        return R4ScaraIKResult(
            target,
            True,
            singular,
            tuple(candidates),
            selected,
            "reachable" if selected is not None else "joint_limits",
        )


def _finite(value, path: str) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError) as error:
        raise R4ScaraKinematicsError(f"{path} must be finite") from error
    if not isfinite(result):
        raise R4ScaraKinematicsError(f"{path} must be finite")
    return result


def _finite_pair(value, path: str) -> tuple[float, float]:
    if not isinstance(value, (tuple, list)) or len(value) != 2:
        raise R4ScaraKinematicsError(f"{path} must contain two finite angles")
    return _finite(value[0], f"{path}[0]"), _finite(value[1], f"{path}[1]")


def _require_in_limits(value: float, limits: tuple[float, float], name: str) -> None:
    if value < limits[0] - _ANGLE_TOLERANCE_RAD or value > limits[1] + _ANGLE_TOLERANCE_RAD:
        raise R4ScaraKinematicsError(f"{name} is outside the R4 CAD limits")


def _nearest_equivalent(
    angle: float,
    limits: tuple[float, float],
    reference: float,
) -> tuple[float, bool]:
    equivalents = tuple(
        angle + turn * _TWO_PI
        for turn in range(-2, 3)
        if limits[0] - _ANGLE_TOLERANCE_RAD
        <= angle + turn * _TWO_PI
        <= limits[1] + _ANGLE_TOLERANCE_RAD
    )
    if equivalents:
        return min(equivalents, key=lambda item: (abs(item - reference), item)), True
    nearest_turn = round((reference - angle) / _TWO_PI)
    return angle + nearest_turn * _TWO_PI, False


def _edge(data: dict, name: str) -> dict:
    edges = data.get("kinematic_edges")
    if not isinstance(edges, dict) or not isinstance(edges.get(name), dict):
        raise R4ScaraKinematicsError(f"kinematic_edges.{name} is required")
    return edges[name]


def _xy(edge: dict, path: str) -> tuple[float, float]:
    xyz = edge.get("xyz_m")
    if not isinstance(xyz, list) or len(xyz) != 3:
        raise R4ScaraKinematicsError(f"{path}.xyz_m must contain three finite metres")
    return _finite(xyz[0], f"{path}.xyz_m[0]"), _finite(xyz[1], f"{path}.xyz_m[1]")


def _yaw(edge: dict, path: str) -> float:
    rpy = edge.get("rpy_rad")
    if not isinstance(rpy, list) or len(rpy) != 3:
        raise R4ScaraKinematicsError(f"{path}.rpy_rad must contain three finite radians")
    return _finite(rpy[2], f"{path}.rpy_rad[2]")


def _require_identity_planar(edge: dict, path: str) -> None:
    xy = _xy(edge, path)
    yaw = _yaw(edge, path)
    if hypot(*xy) > _GEOMETRY_TOLERANCE_M or abs(yaw) > _ANGLE_TOLERANCE_RAD:
        raise R4ScaraKinematicsError(f"{path} must remain the frozen R4 planar identity")


def load_scara_geometry(
    kinematics_path: str | Path,
    runtime: R4RuntimeConfig,
) -> R4ScaraGeometry:
    """Derive the planar model from CAD handoff edges and R4 runtime limits."""
    path = Path(kinematics_path)
    if not path.is_file():
        raise R4ScaraKinematicsError(f"R4 kinematics file does not exist: {path}")
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("schema_version") != 1:
        raise R4ScaraKinematicsError("unsupported R4 kinematics schema_version")
    if data.get("model_version") != "R4_R4.0_conservative_cad_prototype":
        raise R4ScaraKinematicsError("kinematics file must target the audited R4 R4 model")
    if runtime.simulation_only is not True:
        raise R4ScaraKinematicsError("R4 SCARA geometry requires simulation-only runtime limits")

    world_base = _edge(data, "world_to_base")
    world_board = _edge(data, "world_to_board")
    slide_zero = _edge(data, "slide_parent_to_linear_zero")
    _require_identity_planar(world_base, "kinematic_edges.world_to_base")
    _require_identity_planar(world_board, "kinematic_edges.world_to_board")
    _require_identity_planar(slide_zero, "kinematic_edges.slide_parent_to_linear_zero")

    base_joint1 = _edge(data, "base_to_joint1")
    joint1_joint2 = _edge(data, "joint1_to_joint2")
    joint2_slide = _edge(data, "joint2_to_slide_parent")
    origin = _xy(base_joint1, "kinematic_edges.base_to_joint1")
    link1_xy = _xy(joint1_joint2, "kinematic_edges.joint1_to_joint2")
    link2_xy = _xy(joint2_slide, "kinematic_edges.joint2_to_slide_parent")
    link1_length = hypot(*link1_xy)
    link2_length = hypot(*link2_xy)
    if link1_length <= _GEOMETRY_TOLERANCE_M or link2_length <= _GEOMETRY_TOLERANCE_M:
        raise R4ScaraKinematicsError("R4 planar link lengths must be positive")
    base_yaw = _yaw(base_joint1, "kinematic_edges.base_to_joint1")
    joint1_fixed_yaw = _yaw(joint1_joint2, "kinematic_edges.joint1_to_joint2")

    joints = runtime.by_name
    for name in ("joint_1", "joint_2"):
        if joints[name].joint_type != "revolute" or joints[name].axis != (0.0, 0.0, 1.0):
            raise R4ScaraKinematicsError(f"{name} must remain a +Z revolute R4 joint")
    return R4ScaraGeometry(
        joint1_origin_xy_m=origin,
        link1_length_m=link1_length,
        link2_length_m=link2_length,
        link1_zero_heading_rad=base_yaw + atan2(link1_xy[1], link1_xy[0]),
        link2_zero_heading_rad=(
            base_yaw + joint1_fixed_yaw + atan2(link2_xy[1], link2_xy[0])
        ),
        tcp_planar_offset_xy_m=(0.0, 0.0),
        joint1_limits_rad=(joints["joint_1"].lower, joints["joint_1"].upper),
        joint2_limits_rad=(joints["joint_2"].lower, joints["joint_2"].upper),
        joint_home_rad=(joints["joint_1"].home, joints["joint_2"].home),
    )


def scan_r4_board_reachability(
    geometry: R4ScaraGeometry,
    grid: R4BoardGrid,
    *,
    reference_rad: Optional[tuple[float, float]] = None,
) -> tuple[R4BoardReachabilityRecord, ...]:
    """Scan every nominal board point without pretending to evaluate collision."""
    records = []
    for file, rank in grid.all_points():
        target = grid.point_xyz_m(file, rank)
        result = geometry.inverse(target[0], target[1], reference_rad=reference_rad)
        selected_positions = None
        selected_branch = None
        if result.selected is not None:
            selected_positions = (result.selected.joint1_rad, result.selected.joint2_rad)
            selected_branch = result.selected.branch
        records.append(R4BoardReachabilityRecord(
            file=file,
            rank=rank,
            target_xyz_m=target,
            geometric_reachable=result.geometric_reachable,
            candidates=result.candidates,
            limit_reachable=result.selected is not None,
            selected_branch=selected_branch,
            selected_joint_positions_rad=selected_positions,
            reason=result.reason,
            collision_proxy_status="not_evaluated",
        ))
    return tuple(records)
