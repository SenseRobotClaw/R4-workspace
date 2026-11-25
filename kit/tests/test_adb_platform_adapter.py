"""Check adapter write boundaries and failures without contacting a real device."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from types import SimpleNamespace

from platform_fixture import ReleaseFixture, KIT, EXPORTER
sys.path.insert(0, str(KIT / 'tools'))
from platform_tar import local_release
from platform_device import PlatformError

SPEC = importlib.util.spec_from_file_location('adb_adapter', KIT / 'tools/adb-platform-adapter.py')
ADAPTER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ADAPTER)


class DeviceTransport:
    serial = 'fixture'

    def __init__(self, stage, fail_install=False, changed_upload=False):
        self.stage = stage
        self.commands = []
        self.fail_install = fail_install
        self.changed_upload = changed_upload
        self.marker = ''
        self.running = True

    def push(self, source, destination):
        self.commands.append('push ' + destination)
        self.uploads = getattr(self, 'uploads', {})
        self.uploads[destination] = ADAPTER.sha256(source)

    def run(self, command, check=True):
        self.commands.append(command)
        output = ''
        if command.startswith('opkg compare-versions '):
            return subprocess.CompletedProcess([], 1, '', '')
        if command.startswith('sha256sum '):
            path = command.split("'")[1]
            output = ('0' * 64 if self.changed_upload else self.uploads[path]) + ' file'
        elif command.startswith('logger '):
            self.marker = command.split("'")[1]
        elif command.startswith('logread'):
            output = self.marker + '\nSDK plugin loaded: "camera"\n'
        elif command == '/etc/init.d/start_web_runtime stop':
            self.running = False
        elif command == '/etc/init.d/start_web_runtime start':
            self.running = True
        elif command.startswith('opkg install ') and self.fail_install:
            raise PlatformError('simulated installation failure')
        return subprocess.CompletedProcess([], 0, output, '')


@unittest.skipUnless(EXPORTER.is_file(), 'requires maintainer web-packages checkout')
class AdapterTest(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        self.fixture = ReleaseFixture(root)
        self.fixture.export()
        self.stage = root / 'stage'
        self.stage.mkdir()
        _, _, self.bundle = local_release(self.fixture.workspace, '2030.1.2', self.stage)
        self.before = {'deviceId': 'fixture', 'model': 'R4-test', 'architecture': 'test-a53',
                       'bootId': 'boot-1', 'platformGeneration': None, 'state': 'running', 'busy': False,
                       'outcomeUnknown': False, 'otherController': False, 'packages': self.fixture.old}
        self.after = {**self.before, 'packages': self.fixture.new}
        self.args = SimpleNamespace(manifest=self.stage / 'bundle-manifest.json', packages_dir=self.stage,
                                    expected=json.dumps({'identity': [self.before[k] for k in ADAPTER.IDENTITY],
                                                         'packages': self.fixture.old}))

    def run_sync(self, transport, devices=None):
        def status(_):
            return {'available': True, 'state': 'running' if transport.running else 'stopped',
                    'running': transport.running, 'busy': False, 'outcomeUnknown': False,
                    'legacyControllerActive': False}
        with patch.object(ADAPTER, 'inspect_device', side_effect=devices or [self.before, self.before, self.after, self.after]), \
             patch.object(ADAPTER, 'runtime_status', side_effect=status), \
             patch.object(ADAPTER, 'installed_packages', return_value=self.fixture.new), \
             patch.object(ADAPTER, 'wait_for_sdk_socket', return_value=True), \
             patch.object(ADAPTER, 'service_scripts_status', return_value={'runtime': True, 'service': True}):
            ADAPTER.sync(transport, self.args)

    def test_preflight_before_shutdown_and_one_install_then_readback(self):
        transport = DeviceTransport(self.stage)
        self.run_sync(transport)
        commands = transport.commands
        precheck = next(i for i, c in enumerate(commands) if c.startswith('opkg --noaction'))
        stop = commands.index('/etc/init.d/start_web_runtime stop')
        self.assertLess(precheck, stop)
        installs = [c for c in commands if c.startswith('opkg install ')]
        self.assertEqual(len(installs), 1)
        self.assertNotIn('web-app-demo', installs[0])
        self.assertTrue(commands[-1].startswith('rm -f '))

    def test_runtime_start_waits_for_idle_without_clearing_busy(self):
        states = [{'available': True, 'state': 'running', 'running': True, 'busy': True,
                   'outcomeUnknown': False, 'legacyControllerActive': False},
                  {'available': True, 'state': 'running', 'running': True, 'busy': False,
                   'outcomeUnknown': False, 'legacyControllerActive': False}]
        with patch.object(ADAPTER, 'runtime_status', side_effect=states), patch.object(ADAPTER.time, 'sleep') as sleep:
            self.assertFalse(ADAPTER.wait_runtime(object(), True)['busy'])
            sleep.assert_called_once_with(0.25)

    def test_runtime_stop_waits_for_transition_without_forced_kill(self):
        states = [{'available': True, 'state': 'stopping', 'running': True},
                  {'available': True, 'state': 'stopped', 'running': False,
                   'busy': False, 'outcomeUnknown': False, 'legacyControllerActive': False}]
        with patch.object(ADAPTER, 'runtime_status', side_effect=states), patch.object(ADAPTER.time, 'sleep') as sleep:
            self.assertFalse(ADAPTER.wait_runtime(object(), False)['running'])
            sleep.assert_called_once_with(0.25)

    def test_downgrade_requires_both_flags_and_uses_opkg_dependency_check(self):
        class DowngradeTransport(DeviceTransport):
            def run(self, command, check=True):
                if command.startswith('opkg compare-versions '):
                    self.commands.append(command)
                    return subprocess.CompletedProcess([], 0, '', '')
                return super().run(command, check)
        transport = DowngradeTransport(self.stage)
        with self.assertRaisesRegex(ValueError, '未经明确授权'):
            self.run_sync(transport)
        self.assertFalse(any(c.endswith(' stop') for c in transport.commands))
        self.args.maintenance = True
        self.args.allow_downgrade = True
        transport = DowngradeTransport(self.stage)
        self.run_sync(transport)
        commands = transport.commands
        precheck = next(i for i,c in enumerate(commands) if c.startswith('opkg --force-downgrade --noaction install '))
        self.assertLess(precheck, commands.index('/etc/init.d/start_web_runtime stop'))
        self.assertEqual(sum(c.startswith('opkg --force-downgrade install ') for c in commands), 1)
        self.assertFalse(any('--force-depends' in c for c in commands))

    def test_install_failure_keeps_uploads_and_never_restarts_or_retries(self):
        transport = DeviceTransport(self.stage, fail_install=True)
        with self.assertRaisesRegex(PlatformError, 'installation failure'):
            self.run_sync(transport)
        self.assertEqual(sum(c.startswith('opkg install ') for c in transport.commands), 1)
        self.assertNotIn('/etc/init.d/start_sdk_service start', transport.commands)
        self.assertFalse(any(c.startswith('rm ') for c in transport.commands))

    def test_busy_changed_device_or_upload_hash_cannot_install(self):
        for kind in ('busy', 'changed', 'hash'):
            with self.subTest(kind=kind):
                transport = DeviceTransport(self.stage, changed_upload=kind == 'hash')
                devices = [{**self.before, 'busy': True}] if kind == 'busy' else (
                    [self.before, {**self.before, 'bootId': 'boot-2'}] if kind == 'changed' else None)
                with self.assertRaises(ValueError):
                    self.run_sync(transport, devices)
                self.assertFalse(any(c.startswith('opkg install ') or c.endswith(' stop') for c in transport.commands))


if __name__ == '__main__':
    unittest.main()
