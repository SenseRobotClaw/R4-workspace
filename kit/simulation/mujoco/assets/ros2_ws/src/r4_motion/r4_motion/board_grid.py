"""Configured R4 board lattice or square centres in the ``board`` frame."""

from dataclasses import dataclass
from math import isfinite, sqrt
from pathlib import Path
from typing import Sequence

import yaml


class R4BoardGridError(ValueError):
    """The board-grid configuration or requested intersection is invalid."""


def _vector3(value, path: str) -> tuple[float, float, float]:
    if not isinstance(value, Sequence) or isinstance(value, (str, bytes)) or len(value) != 3:
        raise R4BoardGridError(f"{path} must contain exactly three finite values")
    try:
        result = tuple(float(item) for item in value)
    except (TypeError, ValueError) as error:
        raise R4BoardGridError(f"{path} must contain exactly three finite values") from error
    if not all(isfinite(item) for item in result):
        raise R4BoardGridError(f"{path} must contain exactly three finite values")
    return result


def _index_range(value, path: str) -> tuple[int, int]:
    if not isinstance(value, Sequence) or isinstance(value, (str, bytes)) or len(value) != 2:
        raise R4BoardGridError(f"{path} must contain [first, last]")
    first, last = value
    if isinstance(first, bool) or isinstance(last, bool) or not isinstance(first, int) or not isinstance(last, int):
        raise R4BoardGridError(f"{path} values must be integers")
    if first >= last:
        raise R4BoardGridError(f"{path} must increase")
    return first, last


@dataclass(frozen=True)
class R4BoardGrid:
    """A finite board-frame lattice, not a calibrated perception model."""

    parent_frame: str
    origin_xyz_m: tuple[float, float, float]
    file_indices: tuple[int, int]
    rank_indices: tuple[int, int]
    file_axis_xyz: tuple[float, float, float]
    rank_axis_xyz: tuple[float, float, float]
    file_pitch_m: float
    rank_pitch_m: float

    def _validate_point(self, file: int, rank: int) -> None:
        if isinstance(file, bool) or isinstance(rank, bool) or not isinstance(file, int) or not isinstance(rank, int):
            raise R4BoardGridError("file and rank must be integer indices")
        if not (
            self.file_indices[0] <= file <= self.file_indices[1]
            and self.rank_indices[0] <= rank <= self.rank_indices[1]
        ):
            raise R4BoardGridError(
                "R4 board grid accepts "
                f"file={self.file_indices[0]}..{self.file_indices[1]} and "
                f"rank={self.rank_indices[0]}..{self.rank_indices[1]}"
            )

    def point_xyz_m(self, file: int, rank: int) -> tuple[float, float, float]:
        """Return one named intersection in metres relative to the board frame."""
        self._validate_point(file, rank)
        file_distance = (file - self.file_indices[0]) * self.file_pitch_m
        rank_distance = (rank - self.rank_indices[0]) * self.rank_pitch_m
        return tuple(
            self.origin_xyz_m[index]
            + file_distance * self.file_axis_xyz[index]
            + rank_distance * self.rank_axis_xyz[index]
            for index in range(3)
        )

    def all_points(self) -> tuple[tuple[int, int], ...]:
        """Return every configured board index in stable file/rank order."""
        return tuple(
            (file, rank)
            for rank in range(self.rank_indices[0], self.rank_indices[1] + 1)
            for file in range(self.file_indices[0], self.file_indices[1] + 1)
        )

    def nearest_point(
        self, point_xyz_m: Sequence[float], *, tolerance_m: float
    ) -> tuple[int, int]:
        """Snap a board-frame point to one grid intersection in the board plane."""
        point = _vector3(point_xyz_m, "board point")
        tolerance = float(tolerance_m)
        if not isfinite(tolerance) or tolerance <= 0.0:
            raise R4BoardGridError("board intersection tolerance must be finite and positive")
        normal = (
            self.file_axis_xyz[1] * self.rank_axis_xyz[2]
            - self.file_axis_xyz[2] * self.rank_axis_xyz[1],
            self.file_axis_xyz[2] * self.rank_axis_xyz[0]
            - self.file_axis_xyz[0] * self.rank_axis_xyz[2],
            self.file_axis_xyz[0] * self.rank_axis_xyz[1]
            - self.file_axis_xyz[1] * self.rank_axis_xyz[0],
        )
        normal_length = sqrt(sum(value * value for value in normal))
        if normal_length <= 1.0e-12:
            raise R4BoardGridError("board-grid file and rank axes must not be parallel")
        unit_normal = tuple(value / normal_length for value in normal)

        nearest = None
        nearest_distance = float("inf")
        for candidate in self.all_points():
            grid_point = self.point_xyz_m(*candidate)
            delta = tuple(point[index] - grid_point[index] for index in range(3))
            normal_distance = sum(
                delta[index] * unit_normal[index] for index in range(3)
            )
            planar_squared = sum(value * value for value in delta) - normal_distance ** 2
            planar_distance = sqrt(max(0.0, planar_squared))
            if planar_distance < nearest_distance:
                nearest = candidate
                nearest_distance = planar_distance
        if nearest is None or nearest_distance > tolerance:
            raise R4BoardGridError(
                "board point is not within tolerance of a board intersection"
            )
        return nearest


def load_board_grid(path: str | Path) -> R4BoardGrid:
    """Load the auditable R4 nominal board lattice configuration."""
    config_path = Path(path)
    if not config_path.is_file():
        raise R4BoardGridError(f"R4 board-grid file does not exist: {config_path}")
    data = yaml.safe_load(config_path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("schema_version") != 1:
        raise R4BoardGridError("unsupported R4 board-grid schema_version")
    if data.get("model_version") != "r4_v2" or data.get("simulation_only") is not True:
        raise R4BoardGridError("board grid must target simulation-only r4_v2")
    if data.get("parent_frame") != "board":
        raise R4BoardGridError("R4 board grid must be expressed in the board frame")

    origin = data.get("origin")
    axes = data.get("axes")
    if not isinstance(origin, dict) or origin.get("grid_index") != [1, 1]:
        raise R4BoardGridError("R4 board origin must be declared as grid index [1, 1]")
    if not isinstance(axes, dict) or not isinstance(axes.get("file"), dict) or not isinstance(axes.get("rank"), dict):
        raise R4BoardGridError("board grid requires file and rank axis records")
    file_axis = axes["file"]
    rank_axis = axes["rank"]
    file_indices = _index_range(file_axis.get("valid_indices"), "axes.file.valid_indices")
    rank_indices = _index_range(rank_axis.get("valid_indices"), "axes.rank.valid_indices")
    if file_indices[0] != 1 or rank_indices[0] != 1:
        raise R4BoardGridError("R4 board indices must start at 1")
    if not (2 <= file_indices[1] <= 19 and 2 <= rank_indices[1] <= 19):
        raise R4BoardGridError("R4 board dimensions must be between 2 and 19")
    try:
        file_pitch = float(file_axis.get("pitch_m"))
        rank_pitch = float(rank_axis.get("pitch_m"))
    except (TypeError, ValueError) as error:
        raise R4BoardGridError("board-grid pitches must be finite positive metres") from error
    if not isfinite(file_pitch) or not isfinite(rank_pitch) or file_pitch <= 0.0 or rank_pitch <= 0.0:
        raise R4BoardGridError("board-grid pitches must be finite positive metres")

    return R4BoardGrid(
        parent_frame="board",
        origin_xyz_m=_vector3(origin.get("xyz_m"), "origin.xyz_m"),
        file_indices=file_indices,
        rank_indices=rank_indices,
        file_axis_xyz=_vector3(file_axis.get("board_axis_xyz"), "axes.file.board_axis_xyz"),
        rank_axis_xyz=_vector3(rank_axis.get("board_axis_xyz"), "axes.rank.board_axis_xyz"),
        file_pitch_m=file_pitch,
        rank_pitch_m=rank_pitch,
    )
