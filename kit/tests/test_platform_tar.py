"""Exercise real signed export, tar validation, and local deployment as one workflow."""
import io
import json
from pathlib import Path
import shutil
import sys
import tarfile
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from platform_fixture import ReleaseFixture, command, digest, KIT, EXPORTER

sys.path.insert(0, str(KIT / 'tools'))
import platform_tar


@unittest.skipUnless(EXPORTER.is_file(), 'requires maintainer web-packages checkout')
class OfflineReleaseTest(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.fixture = ReleaseFixture(self.root)
        self.fixture.export()
        self.workspace = self.fixture.workspace
        self.archive = self.workspace / 'packages/releases/web-platform-2030.1.2.tar.gz'
        self.index = json.loads((self.archive.parent / 'index.json').read_bytes())
        self.entry = self.index['releases'][0]

    def verify(self, path=None, entry=None):
        stage = self.root / 'stage'
        if stage.exists():
            shutil.rmtree(stage)
        stage.mkdir()
        return platform_tar.verify_tar(path or self.archive, stage, entry or self.entry, self.fixture.trust)

    def rewrite(self, transform):
        output = self.root / 'modified.tar.gz'
        with tarfile.open(self.archive) as source, tarfile.open(output, 'w:gz') as archive:
            for member in source:
                body = source.extractfile(member).read()
                changed, body = transform(member, body)
                changed.size = len(body) if changed.isfile() else 0
                archive.addfile(changed, io.BytesIO(body) if changed.isfile() else None)
        return output, {**self.entry, 'sha256': digest(output.read_bytes())}

    def test_real_export_is_complete_idempotent_and_reads_tag_not_worktree(self):
        before = self.archive.read_bytes()
        source = self.fixture.repo / 'releases/2030.1.2/manifest.json'
        source.write_text('dirty worktree')
        self.fixture.export()
        self.assertEqual(self.archive.read_bytes(), before)
        bundle = self.verify()
        self.assertNotIn('web-app-demo', platform_tar.package_map(bundle['packages']))
        with tarfile.open(self.archive) as archive:
            self.assertTrue(any('web-app-demo' in member.name for member in archive))
        self.fixture.export('--sdk-contract', '1.4.0', ok=False)
        self.assertIn('different content', self.fixture.export('--upgrade-from', 'v2030.1.2', ok=False).stderr)
        command('git', '-C', self.fixture.repo, 'tag', 'v2030.unsigned')
        self.assertNotEqual(self.fixture.export('--tag', 'v2030.unsigned', ok=False).returncode, 0)
        self.assertEqual(self.archive.read_bytes(), before)

    def test_path_links_duplicates_extra_files_and_limits_are_rejected(self):
        for mutation in ('escape', 'symlink', 'hardlink', 'special', 'duplicate', 'extra'):
            with self.subTest(mutation=mutation):
                def transform(member, body):
                    if member.name.endswith('release.json'):
                        if mutation == 'escape':
                            member.name = '../escape'
                        elif mutation == 'symlink':
                            member.type = tarfile.SYMTYPE
                            member.linkname = '/tmp/escape'
                        elif mutation == 'hardlink':
                            member.type = tarfile.LNKTYPE
                            member.linkname = 'release.json'
                        elif mutation == 'special':
                            member.type = tarfile.FIFOTYPE
                        elif mutation == 'duplicate':
                            member.name = member.name.replace('release.json', 'manifest.json')
                        elif mutation == 'extra':
                            member.name = member.name.replace('release.json', 'extra.json')
                    return member, body
                path, entry = self.rewrite(transform)
                with self.assertRaises((ValueError, KeyError)):
                    self.verify(path, entry)
        with patch.object(platform_tar, 'MAX_TOTAL', 1):
            with self.assertRaisesRegex(ValueError, '体积超限'):
                self.verify()
        self.assertFalse((self.root / 'escape').exists())

    def test_lfs_pointer_reports_download_step_before_unpacking(self):
        pointer = self.root / "pointer.tar.gz"
        pointer.write_text("version https://git-lfs.github.com/spec/v1\noid sha256:" + "0" * 64 + "\nsize 106302379\n")
        with self.assertRaisesRegex(ValueError, "git lfs pull"):
            self.verify(pointer)

    def test_tampered_digest_signature_and_ipk_stop_validation(self):
        with self.assertRaisesRegex(ValueError, 'SHA-256'):
            self.verify(entry={**self.entry, 'sha256': '0' * 64})
        for ending in ('bundle-manifest.json.sig', '.ipk'):
            path, entry = self.rewrite(lambda member, body: (member, b'corrupt')
                                      if member.name.endswith(ending) else (member, body))
            with self.assertRaisesRegex(ValueError, '签名|大小|摘要'):
                self.verify(path, entry)

    def deploy(self, *extra, ok=True):
        adapter = self.root / 'mock-device.py'
        if not adapter.exists():
            shutil.copyfile(KIT / 'tests/fixtures/mock-device.py', adapter)
            adapter.chmod(0o755)
        result = command(sys.executable, KIT / 'tools/deploy-app.py', '--workspace', self.workspace,
                         '--platform-only', '--release', '2030.1.2', '--adapter', adapter,
                         '--target', 'fixture', *extra, ok=ok)
        return json.loads(result.stdout) if ok else result.stderr

    def device(self, packages, **overrides):
        device = {'deviceId': 'fixture', 'model': 'R4-test', 'architecture': 'test-a53',
                  'bootId': 'boot-1', 'platformGeneration': 'generation-1', 'state': 'running',
                  'busy': False, 'outcomeUnknown': False, 'otherController': False, 'packages': packages}
        device.update(overrides)
        (self.root / 'device.json').write_text(json.dumps(device))

    def test_offline_plan_apply_cleanup_and_repeat_without_app_install(self):
        self.device(self.fixture.old)
        plan = self.deploy()
        self.assertEqual(plan['status'], 'update-required')
        self.assertIn('重新确认', self.deploy('--apply', '--approve-update', 'invalid', ok=False))
        result = self.deploy('--apply', '--approve-update', plan['approval'])
        self.assertEqual(result['status'], 'platform-synced')
        self.assertEqual(self.deploy()['status'], 'ready')
        self.assertNotIn('deploy-app', (self.root / 'operations').read_text())
        self.assertEqual(list((self.workspace / '.r4/platform').iterdir()), [])
        self.assertTrue(self.archive.exists())

    def test_maintenance_requires_explicit_flags_and_binds_approval(self):
        self.device({**self.fixture.old, 'sdk-service': '9.0-r1'})
        self.assertIn('更新路径', self.deploy(ok=False))
        plan = self.deploy('--maintenance', '--allow-downgrade')
        self.assertTrue(plan['maintenance'])
        self.assertTrue(plan['allowDowngrade'])
        self.assertFalse(plan['sourceCertified'])
        self.assertIn('需要 --maintenance', self.deploy('--allow-downgrade', ok=False))
        other = self.deploy('--maintenance')
        self.assertNotEqual(other['approval'], plan['approval'])
        self.assertNotIn('sync', (self.root / 'operations').read_text())

    def test_failed_adapter_preserves_archive_logs_diagnostic_and_stops(self):
        self.device(self.fixture.old)
        plan = self.deploy()
        adapter = self.root / 'mock-device.py'
        adapter.write_text(adapter.read_text().replace('    if args.operation == "sync":',
                          '    if args.operation == "sync":\n        raise RuntimeError("fixture sync failed")'))
        error = self.deploy('--apply', '--approve-update', plan['approval'], ok=False)
        self.assertIn('fixture sync failed', error)
        diagnostic = next((self.workspace / '.r4/diagnostics').glob('*.json'))
        self.assertIn('fixture sync failed', json.loads(diagnostic.read_text())['stderr'])
        self.assertEqual(json.loads((self.root / 'device.json').read_text())['packages'], self.fixture.old)
        self.assertEqual(list((self.workspace / '.r4/platform').iterdir()), [])
        self.assertTrue(self.archive.is_file())
        self.assertNotIn('deploy-app', (self.root / 'operations').read_text())

    def test_sdk_contract_mismatch_stops_before_device_access(self):
        tools = self.workspace / 'kit/tools'
        for name in ('deploy-app.py', 'cli_locale.py', 'run_log.py'):
            shutil.copyfile(KIT / 'tools' / name, tools / name)
        (self.workspace / 'kit/platform.lock.json').write_text(json.dumps({'contract': {'version': '1.4.0'}}))
        result = command(sys.executable, tools / 'deploy-app.py', '--workspace', self.workspace,
                         '--platform-only', '--release', '2030.1.2', '--adapter', '/missing-adapter',
                         '--target', 'fixture', ok=False)
        self.assertIn('SDK 契约不兼容', result.stderr)
        self.assertFalse((self.root / 'operations').exists())

    def test_changed_device_busy_contract_and_unapproved_source_block_writes(self):
        self.device(self.fixture.old)
        plan = self.deploy()
        self.device(self.fixture.old, bootId='boot-2')
        self.assertIn('重新确认', self.deploy('--apply', '--approve-update', plan['approval'], ok=False))
        self.device(self.fixture.old, busy=True)
        self.assertIn('设备忙', self.deploy(ok=False))
        self.device({**self.fixture.old, 'sdk-service': '9.0-r1'})
        self.assertIn('更新路径', self.deploy(ok=False))
        self.device(self.fixture.old)
        self.index['releases'][0]['sha256'] = '0' * 64
        (self.archive.parent / 'index.json').write_text(json.dumps(self.index))
        self.assertIn('SHA-256', self.deploy(ok=False))
        self.assertNotIn('sync', (self.root / 'operations').read_text())


if __name__ == '__main__':
    unittest.main()
