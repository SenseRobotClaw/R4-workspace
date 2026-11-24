"""可选 MuJoCo 环境下验证真实仿真位姿、权限和复位。"""
import importlib.util
from pathlib import Path
import sys
import unittest

KIT = Path(__file__).resolve().parents[1]
AVAILABLE = importlib.util.find_spec("mujoco") is not None


@unittest.skipUnless(AVAILABLE, "需启用 uv simulation extra")
class SimulationTest(unittest.TestCase):
    def test_piece_is_lifted_released_and_reset(self):
        sys.path.insert(0, str(KIT / "tools"))
        self.addCleanup(sys.path.pop, 0)
        from r4_sim.motion import MotionError, PIECE, SOURCE, TARGET
        from r4_sim.sdk_rpc import invoke
        from r4_sim.simulation import Simulation

        simulation = Simulation(KIT / "simulation/mujoco/assets")
        self.addCleanup(simulation.close)
        permissions = {"device.read", "arm.motion"}
        start = simulation.read()
        self.assertEqual(len(start["pieces"]), 32)
        self.assertEqual(len(start["joints"]), 3)
        self.assertEqual(invoke(simulation, permissions, "device.getCapabilities", {})["runtimeMode"], "sim")

        def move(action, position):
            return invoke(simulation, permissions, "arm.moveTo", {
                "frame": "board", "boardMode": 0, "action": action, "x": position[0], "y": position[1],
            })

        with self.assertRaises(MotionError) as denied:
            invoke(simulation, {"device.read"}, "arm.home", {})
        self.assertEqual(denied.exception.code, "PERMISSION_DENIED")
        self.assertTrue(move("pick", SOURCE)["completed"])
        held = simulation.read()
        self.assertEqual(held["held"], PIECE)
        self.assertGreater(held["pieces"][PIECE][2], start["pieces"][PIECE][2])
        self.assertTrue(move("place", TARGET)["completed"])
        end = simulation.read()
        self.assertIsNone(end["held"])
        self.assertFalse(end["fixture"]["sourceOccupied"])
        self.assertAlmostEqual(end["fixture"]["pieceCell"][0], TARGET[0], delta=0.07)
        self.assertAlmostEqual(end["fixture"]["pieceCell"][1], TARGET[1], delta=0.07)
        simulation.command("reset")
        self.assertTrue(simulation.read()["fixture"]["sourceOccupied"])
        self.assertGreater(simulation.read()["sceneEpoch"], start["sceneEpoch"])
