"""Frozen prospective synthetic settings-only CLI checks; explicit release required."""
import base64
import copy
from datetime import datetime, timezone
import gzip
import hashlib
import json
import os
from pathlib import Path
import selectors
import shutil
import signal
import subprocess
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parents[4]
RAW = ROOT / '.product/evaluations/empty-own-backup-v1/calibrated-first/raw.json.gz'
FIXTURE = ROOT / '.product/evaluations/cli-remove-target-scope-v1/fixture.json'
RAW_SHA = '23a8a6f45f01e1a17016c4ddfa6e35f36ab788beb3d45ffa515ae6b09f2ba586'
EMPTY_SHA = '3fba50e6d12f9bd6e9c775cae514133cd9fc0ca0fc351f4f73d97f55f6f46cdf'
POPULATED_SHA = '325935c48cd176746c9be421a4fffd8d8bd2faef23486c60a8fda1e3dc816082'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def encoded(data):
    return base64.b64encode(data).decode('ascii')

def inputs():
    raw = gzip.decompress(RAW.read_bytes())
    if sha(raw) != RAW_SHA:
        raise ValueError('Exact O105 raw required')
    source = json.loads(raw)
    result = {}
    for name, expected, size in [('empty', EMPTY_SHA, 432), ('populated', POPULATED_SHA, 12324)]:
        data = source['exports'][name]['text'].encode('utf8')
        if sha(data) != expected or len(data) != size:
            raise ValueError('Exact real browser download required')
        result[name] = data
    return result

def legacy_destination(fixture):
    raw = copy.deepcopy(fixture)
    del raw['prompts'][0]['body']
    raw['prompts'][0]['variables']['unused_authored'] = {
        'name': 'unused_authored', 'required': False, 'inputKind': 'text'
    }
    return raw

def settings_receipt(out, err):
    return out == b'' and err == b'Settings restored. Current prompts and history were kept.\n'

def exact(a, b):
    return json.dumps(a, sort_keys=True, ensure_ascii=False) == json.dumps(b, sort_keys=True, ensure_ascii=False)

def snapshot(root, library):
    tree = {}
    for item in sorted(root.rglob('*')):
        if item.is_symlink():
            raise ValueError('Unexpected owned symlink')
        stat = item.stat()
        tree[str(item.relative_to(root))] = ({'directory': True} if item.is_dir() else
            {'sha256': sha(item.read_bytes()), 'bytes': stat.st_size, 'mtimeNs': stat.st_mtime_ns})
    data = library.read_bytes() if library.is_file() else None
    parsed, parse_error = None, None
    if data is not None:
        try:
            parsed = json.loads(data)
        except (ValueError, UnicodeDecodeError) as error:
            parse_error = str(error)
    return {'exists': data is not None, 'base64': encoded(data) if data is not None else None,
            'sha256': sha(data) if data is not None else None,
            'data': parsed, 'parseError': parse_error, 'tree': tree}

def run_cli(arguments, env, root, record, overall_deadline):
    started = time.monotonic()
    deadline = min(started + 5, overall_deadline)
    byte_cap = 65536
    with subprocess.Popen(arguments, cwd=root, env=env, stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True) as child:
        record.update(pid=child.pid, arguments=arguments, startedAt=time.time())
        streams = {"stdout": bytearray(), "stderr": bytearray()}
        with selectors.DefaultSelector() as ready:
            ready.register(child.stdout, selectors.EVENT_READ, "stdout")
            ready.register(child.stderr, selectors.EVENT_READ, "stderr")
            while ready.get_map():
                interval = deadline - time.monotonic()
                if interval <= 0:
                    record["fault"] = "subprocess deadline"
                    break
                for key, _ in ready.select(interval):
                    stream = streams[key.data]
                    data = os.read(key.fd, min(4096, byte_cap + 1 - len(stream)))
                    stream.extend(data)
                    if not data:
                        ready.unregister(key.fileobj)
                    if len(stream) > byte_cap:
                        record["fault"] = key.data + " cap"
                        break
                if record.get("fault"):
                    break
        if not record.get("fault"):
            try:
                child.wait(timeout=max(0, deadline - time.monotonic()))
            except subprocess.TimeoutExpired:
                record["fault"] = "subprocess deadline"
        if record.get("fault"):
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            child.wait(timeout=1)
        out, err = (bytes(streams[name]) for name in ("stdout", "stderr"))
        record.update(exit=child.returncode, stdout=encoded(out), stderr=encoded(err), finishedAt=time.time(),
                      elapsedMs=round((time.monotonic() - started) * 1000))
        if record.get("fault"):
            raise ValueError("CLI subprocess observation stopped: " + record["fault"])
    return out, err


def verify(release):
    if release.get('runtimeAuthorized') is not True:
        raise ValueError('Separate explicit runtime release required')
    node = Path(release['node']).resolve(strict=True)
    source = Path(release['source']).resolve(strict=True)
    bundle = source / 'bin/promptdeck.mjs'
    if sha(node.read_bytes()) != release['nodeSha256'] or sha(bundle.read_bytes()) != release['bundleSha256']:
        raise ValueError('Exact executable/package required')
    proof_relative = '.product/evaluations/settings-only-backup-restore-v1/candidate-verification.json'
    if release.get('candidateVerificationPath') != proof_relative:
        raise ValueError('Exact coordinator candidate proof required')
    proof_bytes = (ROOT / proof_relative).read_bytes()
    proof = json.loads(proof_bytes)
    if sha(proof_bytes) != release['candidateVerificationSha256'] or proof_bytes != subprocess.check_output(
            ['git', 'show', release['freezeRevision']+':'+proof_relative], cwd=ROOT, timeout=3):
        raise ValueError('Candidate proof not frozen')
    if (proof.get('verified') is not True or proof['revision'] != release['revision'] or
            proof['baseRevision'] != release['baseRevision'] or Path(proof['source']).resolve(strict=True) != source or
            proof['cliSha256'] != release['bundleSha256'] or Path(proof['nodeExecutable']).resolve(strict=True) != node or
            proof['nodeSha256'] != release['nodeSha256']):
        raise ValueError('Candidate release/proof mismatch')
    subprocess.check_call(['git', 'merge-base', '--is-ancestor', release['baseRevision'], release['revision']], cwd=ROOT, timeout=3)
    for revision in [release['revision'], release['baseRevision'], release['freezeRevision']]:
        if len(revision) != 40 or subprocess.check_output(['git', 'rev-parse', '--verify', revision+'^{commit}'], cwd=ROOT, timeout=3).decode().strip() != revision:
            raise ValueError('Exact Git revision required')
    for relative, expected in release['observerHashes'].items():
        actual = (ROOT / relative).read_bytes()
        frozen = subprocess.check_output(['git', 'show', release['freezeRevision']+':'+relative], cwd=ROOT, timeout=3)
        if sha(actual) != expected or actual != frozen:
            raise ValueError('Exact frozen observer mismatch')
    required = [str(Path(__file__).resolve().relative_to(ROOT)), str(FIXTURE.relative_to(ROOT)), str(RAW.relative_to(ROOT)), str(Path(__file__).with_name('README.md').resolve().relative_to(ROOT)), str(Path(__file__).with_name('offline.py').resolve().relative_to(ROOT))]
    if not all(name in release['observerHashes'] for name in required):
        raise ValueError('Missing method/input pin')
    for relative in ['src/cli/run.ts', 'src/cli/args.ts', 'src/core/library.ts', 'src/core/fileStore.ts', 'src/shared/backup/validateBackup.ts', 'src/shared/backup/migrateBackup.ts', 'src/shared/backup/importPlan.ts', 'src/shared/backup/index.ts', 'src/shared/backup/types.ts', 'src/shared/settings/validateSettings.ts', 'src/shared/settings/defaultSettings.ts']:
        actual = (source / relative).read_bytes()
        frozen = subprocess.check_output(['git', 'show', release['revision']+':'+relative], cwd=ROOT, timeout=3)
        if actual != frozen or sha(actual) != release['sourceHashes'][relative]:
            raise ValueError('Git/source mismatch: '+relative)
    return node, bundle

def observe(release, report):
    node, bundle = verify(release)
    original = inputs()
    empty = json.loads(original['empty'])
    populated = json.loads(original['populated'])
    fixture = json.loads(FIXTURE.read_bytes())['library']
    if fixture['settings'] == empty['data']['settings'] or len(fixture['prompts']) != 2:
        raise ValueError('Distinct settings and two complete fixtures required')
    deadline = time.monotonic() + 30
    owned = Path(tempfile.mkdtemp(prefix='pd106-cli-', dir='/tmp')).resolve()
    report['ownedRoot'] = str(owned)
    def lane(name, data, mode, apply=False, absent=False, expected='refusal', destination=None):
        if time.monotonic() >= deadline:
            raise ValueError('Overall30s cap')
        root = owned / name
        root.mkdir(mode=0o700)
        for folder in ['home', 'tmp']:
            (root / folder).mkdir(mode=0o700)
        source = root / 'backup.json'
        source.write_bytes(data)
        library = root / 'future' / 'library.json'
        if not absent:
            library.parent.mkdir(mode=0o700)
            library.write_text(json.dumps(fixture if destination is None else destination, ensure_ascii=False, indent=2)+'\n')
            library.chmod(0o600)
        before = snapshot(root, library)
        record = {'id': name, 'inputSha256': sha(data), 'before': before, 'process': {}}
        report['cases'].append(record)
        args = [str(node), str(bundle), 'import', str(source), '--library', str(library)]
        if mode is not None:
            args += ['--mode', mode]
        if not apply:
            args += ['--dry-run', '--json']
        env = {'HOME': str(root/'home'), 'TMPDIR': str(root/'tmp'), 'PATH': str(node.parent), 'LANG': 'C', 'TZ': 'UTC', 'NO_COLOR': '1', 'EDITOR': '', 'VISUAL': ''}
        out, err = run_cli(args, env, root, record['process'], deadline)
        after = record['after'] = snapshot(root, library)
        checks = {'completeProcess': record['process']['exit'] is not None and not record['process'].get('fault')}
        if expected == 'refusal':
            checks.update(rejected=record['process']['exit'] != 0, noFalseSuccess=not out and b'Imported' not in err,
                          exactState=before == after, noFirstUse=not absent or not library.parent.exists())
            if name.startswith(('default-', 'replace-')):
                checks['explicitModeGuidance'] = b'merge-update' in err and bool(err.strip())
        elif expected == 'preview':
            summary = json.loads(out) if out else None
            record['summary'] = summary
            checks.update(success=record['process']['exit'] == 0 and not err, exactState=before == after,
                          actualPreview=isinstance(summary, dict) and summary.get('mode') == 'merge-update' and type(summary.get('promptCount')) is int and summary.get('promptCount') == len(json.loads(data)['data']['prompts']) and summary.get('settingsIncluded') is True and type(summary.get('settingsChangeCount')) is int and summary.get('settingsChangeCount', 0) >= 1)
        else:
            predicted = copy.deepcopy(before['data'])
            predicted['settings'] = copy.deepcopy(empty['data']['settings'])
            actual = after['data']
            # The existing file transaction owns its top-level commit timestamp.
            predicted['updatedAt'] = actual.get('updatedAt') if actual else None
            record['expected'] = predicted
            clock_valid = False
            try:
                timestamp = datetime.strptime(actual['updatedAt'], '%Y-%m-%dT%H:%M:%S.%fZ').replace(tzinfo=timezone.utc).timestamp()
                clock_valid = record['process']['startedAt'] <= timestamp <= record['process']['finishedAt']
            except (ValueError, TypeError, KeyError):
                pass
            checks.update(success=record['process']['exit'] == 0 and settings_receipt(out, err),
                          exactSettingsAndAllPromptHistory=exact(actual, predicted),
                          validCommitClock=clock_valid)
        record['checks'] = checks
        record['passed'] = all(checks.values())
        if not record['passed']:
            raise ValueError('First failed observation/control; retain actual case '+name)
    try:
        lane('empty-preview', original['empty'], 'merge-update', expected='preview')
        lane('empty-apply', original['empty'], 'merge-update', apply=True, expected='apply')
        for mode, label in [(None, 'default'), ('replace', 'replace')]:
            for absent in [False, True]:
                lane(label+('-absent' if absent else '-populated'), original['empty'], mode, apply=True, absent=absent)
        negatives = {}
        for name in ['missing-prompts', 'malformed-prompts', 'missing-settings', 'null-settings', 'incomplete-settings', 'invalid-toggle']:
            data = copy.deepcopy(empty)
            if name == 'missing-prompts': del data['data']['prompts']
            elif name == 'malformed-prompts': data['data']['prompts'] = {}
            elif name == 'missing-settings': del data['data']['settings']
            elif name == 'null-settings': data['data']['settings'] = None
            elif name == 'incomplete-settings': data['data']['settings'] = {'trigger': '%%'}
            else: data['data']['settings']['rememberVariableValues'] = 'yes'
            negatives[name] = data
        negatives['legacy-missing-list'] = {'settings': copy.deepcopy(empty['data']['settings'])}
        for name, data in negatives.items():
            lane(name, (json.dumps(data, ensure_ascii=False)+'\n').encode(), 'merge-update', apply=True)
        lane('ordinary-populated-preview', original['populated'], 'merge-update', expected='preview')
        lane('legacy-raw-empty-apply', original['empty'], 'merge-update', apply=True, expected='apply', destination=legacy_destination(fixture))
        report['outcome'] = 'all-cli-controls-pass'
    finally:
        report['childrenReaped'] = all(c['process'].get('exit') is not None for c in report['cases'])
        if report['childrenReaped']:
            shutil.rmtree(owned)
        report['ownedRootAbsent'] = not owned.exists()
        report['deadlineMet'] = time.monotonic() < deadline

def main():
    release_path, output = map(Path, sys.argv[1:])
    report = {'kind': 'Synthetic exact settings-only CLI restore controls', 'cases': [], 'outcome': 'incomplete'}
    try:
        observe(json.loads(release_path.read_bytes()), report)
    except (OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as error:
        report['fault'] = str(error)
    payload = (json.dumps(report, ensure_ascii=False, indent=2)+'\n').encode()
    if len(payload) > 1048576:
        payload = (json.dumps({'outcome': 'incomplete', 'fault': '1MiB raw cap', 'unwrittenBytes': len(payload), 'unwrittenSha256': sha(payload), 'ownedRootAbsent': report.get('ownedRootAbsent')})+'\n').encode()
    with output.open('xb') as file:
        file.write(payload)
    return 0 if report['outcome'] == 'all-cli-controls-pass' and report.get('ownedRootAbsent') and report.get('deadlineMet') else 1

if __name__ == '__main__':
    raise SystemExit(main())
