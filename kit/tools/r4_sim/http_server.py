"""Adapt the MuJoCo SDK implementation to the loopback HTTP transport."""
from functools import partial

import sdk_http
from .sdk_rpc import METHODS, invoke


def serve_app(simulation, assets, entry, permissions, port, run_log=None):
    return sdk_http.serve_app(
        assets, entry, permissions, port, partial(invoke, simulation, frozenset(permissions)),
        METHODS, simulation=simulation, run_log=run_log, mode="simulation",
    )
