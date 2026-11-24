"""Small, per-operation JSONL logs in the workspace's ignored state directory."""

from datetime import datetime, timezone
import json
import re
import sys
from uuid import uuid4


def stamp():
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ")


def directory(parent, name, *, create=True):
    path = parent / name
    if path.is_symlink() or path.exists() and not path.is_dir():
        raise ValueError(f"日志目录必须是普通目录: {path}")
    if create:
        path.mkdir(exist_ok=True)
    return path


def log_directory(workspace, *, create=True):
    return directory(directory(workspace, ".r4", create=create), "logs", create=create)


def label(value):
    """Keep IDs and error codes, omitting paths, tokens and arbitrary text."""
    if isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.:-]{0,119}", value):
        return value
    return None


class RunLog:
    """Record one App run or deployment without capturing process output."""

    def __init__(self, workspace, operation, app):
        self.folder = log_directory(workspace)
        self.run_id = f"{stamp()}-{uuid4().hex}"
        self.path = self.folder / f"{self.run_id}.jsonl"
        self.operation = operation
        self.app = label(app)
        self.stage = "startup"

    def __enter__(self):
        with self.path.open("x", encoding="utf-8") as stream:
            stream.write(self.line("started"))
        return self

    def line(self, event, **details):
        entry = {"time": stamp(), "runId": self.run_id, "operation": self.operation,
                 "app": self.app, "event": event, **details}
        return json.dumps(entry, ensure_ascii=False) + "\n"

    def record(self, event, **details):
        try:
            with self.path.open("a", encoding="utf-8") as stream:
                stream.write(self.line(event, **details))
        except OSError:
            print("警告：无法继续写入本次工作区日志", file=sys.stderr)

    def step(self, stage):
        self.stage = stage
        self.record("stage", stage=stage)

    def __exit__(self, kind, error, trace):
        if kind is None:
            self.record("finished", status="ok")
        elif isinstance(error, KeyboardInterrupt):
            self.record("interrupted", stage=self.stage)
        else:
            self.record("failed", stage=self.stage, errorType=kind.__name__)
