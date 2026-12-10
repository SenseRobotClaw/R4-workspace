"""Small real signed Git releases/IPKs for offline exporter and consumer tests."""
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile

KIT = Path(__file__).resolve().parents[1]
CONTRACT_VERSION = json.loads((KIT / 'platform.lock.json').read_text(encoding='utf-8'))['contract']['version']
EXPORTER = KIT.parents[1] / 'web-packages/tools/export_workspace_release.py'
SIGNER = 'fixture@example.invalid'


def command(*args, ok=True):
    result = subprocess.run([str(a) for a in args], capture_output=True, text=True)
    if (result.returncode == 0) != ok:
        raise AssertionError(result.stderr + result.stdout)
    return result


def digest(data):
    return hashlib.sha256(data).hexdigest()


def tar_bytes(files):
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode='w:gz') as archive:
        for name, body in files.items():
            member = tarfile.TarInfo('./' + name)
            member.size = len(body)
            archive.addfile(member, io.BytesIO(body))
    return stream.getvalue()


class ReleaseFixture:
    def __init__(self, root):
        self.root = root
        self.repo = root / 'source'
        self.workspace = root / 'workspace'
        self.key = root / 'key'
        command('ssh-keygen', '-q', '-t', 'ed25519', '-N', '', '-f', self.key)
        self.trust = root / 'allowed_signers'
        self.trust.write_text(SIGNER + ' ' + self.key.with_suffix('.pub').read_text())
        self.repo.mkdir()
        (self.repo / 'signing').mkdir()
        shutil.copyfile(self.trust, self.repo / 'signing/allowed_signers')
        command('git', '-C', self.repo, 'init', '-q')
        for key, value in [('user.name', 'Fixture'), ('user.email', SIGNER),
                           ('gpg.format', 'ssh'), ('user.signingkey', str(self.key))]:
            command('git', '-C', self.repo, 'config', key, value)
        (self.workspace / 'kit/tools').mkdir(parents=True)
        for name in ('platform_tar.py', 'platform_release.py'):
            shutil.copyfile(KIT / 'tools' / name, self.workspace / 'kit/tools' / name)
        (self.workspace / 'kit/signing').mkdir()
        shutil.copyfile(self.trust, self.workspace / 'kit/signing/allowed_signers')
        self.old = self.release('2030.1.1', '1.0-r1')
        self.new = self.release('2030.1.2', '1.0-r2')

    def release(self, version, package_version):
        root = self.repo / 'releases' / version
        (root / 'packages').mkdir(parents=True)
        contract = self.repo / 'contracts' / CONTRACT_VERSION
        (contract / 'conformance').mkdir(parents=True, exist_ok=True)
        suite = b'# frozen fixture, not executed during installation\n'
        (contract / 'conformance/verify.py').write_bytes(suite)
        contract_data = {'version': CONTRACT_VERSION, 'files': {'conformance/verify.py': digest(suite)},
                         'testSuiteSha256': digest(suite)}
        (contract / 'contract.json').write_text(json.dumps(contract_data))
        binding = {'version': CONTRACT_VERSION, 'sha256': digest((contract / 'contract.json').read_bytes()),
                   'testSuiteSha256': digest(suite)}
        components = []
        for role, identifier, name, payload in [
            ('service', 'sdk-service', 'sdk-service', {
                'etc/init.d/start_sdk_service': b'#!/bin/sh\n',
                'etc/web-platform-release.json': json.dumps({'schemaVersion': 1, 'release': version,
                                                             'tag': 'v' + version}).encode()}),
            ('plugin', 'camera', 'sdk-plugin-camera', {'usr/lib/test-plugin': b'plugin'}),
            ('runtime', 'web-runtime', 'web-runtime', {'etc/init.d/start_web_runtime': b'#!/bin/sh\n'}),
            ('app', 'demo', 'web-app-demo', {
                'usr/share/web-apps/demo/index.html': b'<html/>',
                'usr/share/web-apps/demo/app.json': json.dumps({'id': 'demo', 'version': package_version}).encode()}),
        ]:
            control = f'Package: {name}\nVersion: {package_version}\nArchitecture: test-a53\n'
            ipk = tar_bytes({'control.tar.gz': tar_bytes({'control': control.encode()}),
                             'data.tar.gz': tar_bytes(payload), 'debian-binary': b'2.0\n'})
            file = f'packages/{name}_{package_version}_test-a53.ipk'
            (root / file).write_bytes(ipk)
            components.append({'role': role, 'id': identifier, 'package': name, 'version': package_version,
                               'architecture': 'test-a53', 'file': file, 'sha256': digest(ipk), 'size': len(ipk)})
        catalog = b'{"capabilities": []}\n'
        (root / 'capability-catalog.json').write_bytes(catalog)
        manifest = {'schemaVersion': 1, 'release': version, 'architecture': 'test-a53',
                    'deviceModels': ['R4-test'], 'sources': {name: {'commit': letter * 40, 'tag': 'v' + version}
                    for name, letter in [('web-runtime', 'a'), ('web-plugins', 'b'), ('web-apps', 'c')]},
                    'contract': binding, 'contracts': {'primary': binding, 'compatible': []}, 'components': components,
                    'capabilityCatalog': {'file': 'capability-catalog.json', 'size': len(catalog), 'sha256': digest(catalog)}}
        report = json.dumps({'schemaVersion': 1, 'contracts': [{'version': CONTRACT_VERSION, 'valid': True}]}).encode()
        (root / 'contract-validation.json').write_bytes(report)
        manifest['contractValidation'] = {'file': 'contract-validation.json', 'size': len(report), 'sha256': digest(report)}
        (root / 'manifest.json').write_text(json.dumps(manifest))
        command('git', '-C', self.repo, 'add', '.')
        command('git', '-C', self.repo, 'commit', '-qm', version)
        command('git', '-C', self.repo, 'tag', '-s', 'v' + version, '-m', version)
        return {c['package']: c['version'] for c in components if c['role'] != 'app'}

    def export(self, *extra, ok=True):
        return command(sys.executable, EXPORTER, '--platform-root', self.repo, '--tag', 'v2030.1.2',
                       '--workspace', self.workspace, '--signing-key', self.key, '--signer', SIGNER,
                       '--upgrade-from', 'v2030.1.1', *extra, ok=ok)
