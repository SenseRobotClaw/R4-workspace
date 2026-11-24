"""Load the explicitly provisional R4 simulation runtime ledger."""

from dataclasses import dataclass
from math import isfinite
from pathlib import Path
from typing import Dict, Sequence, Tuple

import yaml


JOINT_NAMES = ("joint_1", "joint_2", "tool_slide_joint")
PROVISIONAL_STATUS = "provisional_simulation_only"


@dataclass(frozen=True)
class R4JointConfig:
    """One R4 independent abstract drive channel."""

    name: str
    joint_type: str
    axis: Tuple[float, float, float]
    lower: float
    upper: float
    home: float
    max_velocity: float
    max_acceleration: float
    effort_limit: float
    position_tolerance: float
    drive_parameter_status: str
    position_tolerance_status: str


@dataclass(frozen=True)
class R4RuntimeConfig:
    """Validated R4 Sim HAL configuration; never a real-drive specification."""

    simulation_only: bool
    timestep_s: float
    control_rate_hz: float
    joint_state_rate_hz: float
    command_timeout_s: float
    command_timeout_status: str
    coordinate_pick_contact_search_m: float
    go_coordinate_pick_contact_search_m: float
    grid_place_contact_search_m: float
    joints: Tuple[R4JointConfig, ...]

    @property
    def by_name(self) -> Dict[str, R4JointConfig]:
        return {joint.name: joint for joint in self.joints}


def _finite_float(value, path: str) -> float:
    try:
        result = float(value)
    except (TypeError, ValueError) as error:
        raise ValueError(f"{path} must be numeric") from error
    if not isfinite(result):
        raise ValueError(f"{path} must be finite")
    return result


def _vector3(value, path: str) -> Tuple[float, float, float]:
    if not isinstance(value, Sequence) or isinstance(value, (str, bytes)) or len(value) != 3:
        raise ValueError(f"{path} must contain exactly three values")
    return tuple(_finite_float(item, f"{path}[{index}]") for index, item in enumerate(value))


def _metadata_value(record, path: str, *, require_provisional: bool = False) -> float:
    if not isinstance(record, dict) or "value" not in record:
        raise ValueError(f"{path} must be a metadata record containing 'value'")
    if require_provisional and record.get("status") != PROVISIONAL_STATUS:
        raise ValueError(f"{path}.status must be {PROVISIONAL_STATUS}")
    return _finite_float(record["value"], f"{path}.value")


def load_runtime_config(path: str | Path) -> R4RuntimeConfig:
    """Load R4 limits and reject accidental use as a real-drive ledger."""
    ledger_path = Path(path)
    if not ledger_path.is_file():
        raise ValueError(f"R4 runtime file does not exist: {ledger_path}")
    data = yaml.safe_load(ledger_path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("schema_version") != 1:
        raise ValueError("unsupported R4 runtime schema_version")
    if data.get("model_version") != "r4_v2":
        raise ValueError("R4 runtime file must target r4_v2")
    if data.get("simulation_only") is not True:
        raise ValueError("R4 runtime must declare simulation_only: true")

    raw_joints = data.get("joints")
    if not isinstance(raw_joints, dict) or set(raw_joints) != set(JOINT_NAMES):
        raise ValueError(f"joints must be exactly {JOINT_NAMES}")
    joints = []
    for name in JOINT_NAMES:
        raw = raw_joints[name]
        if not isinstance(raw, dict):
            raise ValueError(f"joints.{name} must be a mapping")
        joint_type = raw.get("type")
        if joint_type not in {"revolute", "prismatic"}:
            raise ValueError(f"joints.{name}.type is unsupported")
        axis = _vector3(raw.get("axis"), f"joints.{name}.axis")
        limits = raw.get("limits")
        if not isinstance(limits, dict):
            raise ValueError(f"joints.{name}.limits must be a mapping")
        lower = _finite_float(limits.get("lower"), f"joints.{name}.limits.lower")
        upper = _finite_float(limits.get("upper"), f"joints.{name}.limits.upper")
        home = _metadata_value(raw.get("home"), f"joints.{name}.home")
        velocity = _metadata_value(raw.get("max_velocity"), f"joints.{name}.max_velocity", require_provisional=True)
        acceleration = _metadata_value(raw.get("max_acceleration"), f"joints.{name}.max_acceleration", require_provisional=True)
        effort = _metadata_value(raw.get("effort_limit"), f"joints.{name}.effort_limit", require_provisional=True)
        tolerance = _metadata_value(
            raw.get("position_tolerance"),
            f"joints.{name}.position_tolerance",
            require_provisional=True,
        )
        if not lower < upper:
            raise ValueError(f"{name}: lower limit must be less than upper")
        if not lower <= home <= upper:
            raise ValueError(f"{name}: home must lie inside its limits")
        if velocity <= 0.0 or acceleration <= 0.0 or effort <= 0.0 or tolerance <= 0.0:
            raise ValueError(f"{name}: provisional drive values must be positive")
        joints.append(R4JointConfig(
            name=name, joint_type=joint_type, axis=axis, lower=lower, upper=upper,
            home=home, max_velocity=velocity, max_acceleration=acceleration,
            effort_limit=effort, position_tolerance=tolerance,
            drive_parameter_status=PROVISIONAL_STATUS,
            position_tolerance_status=PROVISIONAL_STATUS,
        ))

    runtime = data.get("runtime")
    if not isinstance(runtime, dict):
        raise ValueError("runtime must be a mapping")
    timestep = _finite_float(runtime.get("timestep_s"), "runtime.timestep_s")
    control_rate = _finite_float(runtime.get("control_rate_hz"), "runtime.control_rate_hz")
    state_rate = _finite_float(runtime.get("joint_state_rate_hz"), "runtime.joint_state_rate_hz")
    timeout = _metadata_value(
        runtime.get("command_timeout_s"),
        "runtime.command_timeout_s",
        require_provisional=True,
    )
    contact_search = _metadata_value(
        runtime.get("coordinate_pick_contact_search_m"),
        "runtime.coordinate_pick_contact_search_m",
        require_provisional=True,
    )
    go_contact_search = _metadata_value(
        runtime.get("go_coordinate_pick_contact_search_m"),
        "runtime.go_coordinate_pick_contact_search_m",
        require_provisional=True,
    )
    place_contact_search = _metadata_value(
        runtime.get("grid_place_contact_search_m"),
        "runtime.grid_place_contact_search_m",
        require_provisional=True,
    )
    if timestep <= 0.0 or control_rate <= 0.0 or state_rate <= 0.0 or timeout <= 0.0:
        raise ValueError("runtime rates and timestep must be positive")
    if contact_search < 0.0:
        raise ValueError("coordinate pick contact search must be non-negative")
    if go_contact_search < contact_search:
        raise ValueError(
            "Go coordinate pick contact search cannot be smaller than the default"
        )
    if place_contact_search < 0.0:
        raise ValueError("grid place contact search must be non-negative")
    if state_rate > control_rate:
        raise ValueError("joint_state_rate_hz cannot exceed control_rate_hz")
    return R4RuntimeConfig(
        True,
        timestep,
        control_rate,
        state_rate,
        timeout,
        PROVISIONAL_STATUS,
        contact_search,
        go_contact_search,
        place_contact_search,
        tuple(joints),
    )
