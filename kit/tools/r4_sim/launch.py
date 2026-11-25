"""启动便携场景、回环 SDK 仿真和可选原生视图。"""
from pathlib import Path
import json
from threading import Thread

from .http_server import serve_app
from .scene import DETAILED_SCENE, RELATIVE_SCENE
from .simulation import Simulation


def load_demo(kit):
    demo = kit / "simulation/mujoco/demo"
    app = json.loads((demo / "app.json").read_text(encoding="utf-8"))
    files = {name: (demo / name).read_bytes() for name in ("index.html", "app.js", "style.css")}
    files["sdk.js"] = (kit / "sdk/sdk.js").read_bytes()
    return app, files


def run_with_viewer(server, display):
    server_thread = Thread(target=server.serve_forever, name="r4-sim-http")
    server_thread.start()
    try:
        display.run()
    finally:
        server.shutdown()
        server_thread.join()


def run(kit, port, viewer=False, app=None, files=None, run_log=None, *, model=None):
    """托管内置演示或已经通过静态校验的独立 App。"""
    assets = kit / "simulation/mujoco/assets"
    model = model or ("detailed" if viewer else "portable")
    scene = DETAILED_SCENE if model == "detailed" else RELATIVE_SCENE
    display = None
    if viewer:
        from .native_viewer import NativeViewer
        display = NativeViewer(assets, scene)
    if app is None:
        app, files = load_demo(kit)
    simulation = Simulation(assets, viewer=display, scene_path=scene)
    try:
        with serve_app(simulation, files, app["entry"], app["permissions"], port, run_log) as server:
            if run_log:
                run_log.record("simulation.listening", port=server.server_port)
            print(f"MuJoCo 仿真地址 {server.origin}/\n场景 {model} SHA-256: {simulation.digest}", flush=True)
            if viewer:
                run_with_viewer(server, display)
            else:
                server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        simulation.close()
