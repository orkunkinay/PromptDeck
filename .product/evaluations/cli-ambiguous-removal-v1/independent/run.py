import errno
import hashlib
import json
import os
from pathlib import Path
import pty
import re
import select
import shutil
import subprocess
import sys
import tempfile
import time

source, revision, expected_sha, output = sys.argv[1:5]
source = Path(source).resolve()
node = sys.argv[5] if len(sys.argv) > 5 else shutil.which('node')
here = Path(__file__).resolve().parent
binary = source / 'bin/promptdeck.mjs'
sha = lambda data: hashlib.sha256(data).hexdigest()
if sha(binary.read_bytes()) != expected_sha:
    raise RuntimeError('Approved packaged CLI SHA mismatch; no runtime launched')
scenarios = json.loads((here / 'scenarios.json').read_text())
root = Path(tempfile.mkdtemp(prefix='pd084-independent-'))
deadline = time.monotonic() + 90
children, descriptors = set(), set()
report = {'evidenceType': 'synthetic actual packaged CLI backup import/valid authoring and private child PTY ownership', 'source': str(source), 'revision': revision, 'cliSha256': expected_sha, 'python': sys.version, 'results': [], 'observers': {}, 'artifacts': {}}
for name in ['run.py', 'scenarios.json', 'fixture.json']:
    report['observers'][name] = sha((here / name).read_bytes())
for name in ['src/cli/run.ts', 'src/core/library.ts', 'src/core/resolve.ts', 'src/core/fileStore.ts']:
    report['artifacts'][name] = sha((source / name).read_bytes())


def remaining(maximum=10):
    value = min(maximum, deadline - time.monotonic())
    if value <= 0:
        raise TimeoutError('Registered 90-second total cap reached')
    return value


def snapshot(filename):
    if not filename.exists():
        return None
    raw = filename.read_bytes()
    stat = filename.stat()
    return {'text': raw.decode(), 'sha256': sha(raw), 'mtimeNs': stat.st_mtime_ns, 'inode': stat.st_ino, 'mode': stat.st_mode & 0o777, 'value': json.loads(raw)}


def tree(directory):
    return [{'path': str(path.relative_to(directory)), 'directory': path.is_dir(), 'mtimeNs': path.stat().st_mtime_ns, 'mode': path.stat().st_mode & 0o777, 'sha256': None if path.is_dir() else sha(path.read_bytes())} for path in sorted(directory.rglob('*'))]


def cli(env, *args):
    result = subprocess.run([node, str(binary), *args], env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=remaining())
    return {'args': list(args), 'status': result.returncode, 'stdout': result.stdout, 'stderr': result.stderr}


def terminal_read(fd, wait):
    if not select.select([fd], [], [], wait)[0]:
        return b''
    try:
        return os.read(fd, 65536)
    except OSError as error:
        if error.errno == errno.EIO:
            return b''
        raise


def confirm(env, token, library, answer='y', interleave=None):
    master, slave = pty.openpty()
    descriptors.update([master, slave])
    process = subprocess.Popen([node, str(binary), 'rm', token], env=env, stdin=slave, stdout=slave, stderr=slave, close_fds=True, start_new_session=True)
    children.add(process)
    os.close(slave)
    descriptors.remove(slave)
    receipt = {'args': ['rm', token], 'transcript': '', 'canonicalQuestion': None, 'beforeAnswer': None, 'interleaving': None}
    report['activeChildReceipt'] = receipt
    raw = b''
    question = None
    stop = time.monotonic() + remaining()
    while time.monotonic() < stop:
        raw += terminal_read(master, 0.03)
        receipt['transcript'] = raw.decode(errors='replace')
        question = re.search(rb'Delete ([^\r\n?]+)\? \[y/N\]', raw)
        if question or process.poll() is not None:
            break
    if not question and process.poll() is None:
        raise TimeoutError('Private confirmation boundary missing after 10 seconds')
    if question:
        receipt['canonicalQuestion'] = question.group(1).decode()
        receipt['beforeAnswer'] = snapshot(library)
        if interleave:
            receipt['interleaving'] = interleave()
        receipt['beforeRelease'] = snapshot(library)
        receipt['answer'] = answer
        os.write(master, (answer + '\n').encode())
    while process.poll() is None:
        remaining()
        raw += terminal_read(master, min(0.03, remaining()))
    for _ in range(3):
        raw += terminal_read(master, 0.01)
    receipt.update(status=process.wait(timeout=remaining()), transcript=raw.decode(errors='replace'))
    children.remove(process)
    os.close(master)
    descriptors.remove(master)
    report.pop('activeChildReceipt', None)
    return receipt


def survives(before, after, removed):
    return before is not None and after is not None and after['value']['prompts'] == [p for p in before['value']['prompts'] if p['id'] != removed] and after['value']['settings'] == before['value']['settings'] and after['value']['kind'] == before['value']['kind'] and after['value']['schemaVersion'] == before['value']['schemaVersion']


def ambiguity_diagnostic(text, token):
    return token in text and bool(re.search(r'ambig|multiple.*(?:prompt|owner)|more than one', text, re.I)) and bool(re.search(r'unique|unambiguous|different.*(?:command|alias|id)', text, re.I)) and not re.search(r'busy|ownership recovery|no prompt found', text, re.I)


try:
    for scenario in scenarios:
        directory = root / scenario['id']
        directory.mkdir(mode=0o700)
        library = directory / 'library.json'
        backup_path = directory / 'backup.json'
        backup = json.loads((here / 'fixture.json').read_text())
        if scenario['kind'] == 'pending':
            next(p for p in backup['data']['prompts'] if p['id'] == 'command-owner')['aliases'] = []
        backup_bytes = json.dumps(backup, indent=2) + '\n'
        backup_path.write_text(backup_bytes)
        backup_path.chmod(0o600)
        env = {**os.environ, 'PROMPTDECK_LIBRARY': str(library), 'TMPDIR': str(directory), 'EDITOR': '/usr/bin/false', 'VISUAL': '/usr/bin/false'}
        entry = {'id': scenario['id'], 'scenario': scenario, 'backup': backup}
        report['results'].append(entry)
        entry['imported'] = cli(env, 'import', str(backup_path), '--mode', 'replace')
        entry['before'] = snapshot(library)
        entry['beforeTree'] = tree(directory)
        saved = (entry['before'] or {}).get('value', {})
        checks = {'actualImportSuccess': entry['imported']['status'] == 0, 'actualDurableRecordsAndOrder': saved.get('prompts') == backup['data']['prompts'], 'actualDurableSettings': saved.get('settings') == backup['data']['settings']}
        entry['checks'] = checks
        if not all(checks.values()):
            entry['preconditionFailed'] = True
            raise RuntimeError('Actual valid import precondition failed; no removal launched')
        if scenario['kind'] == 'pending':
            def add_alias():
                receipt = cli(env, 'edit', '/alias-owner', '--alias', '/shared-address')
                return {'setup': 'Actual valid packaged alias authoring; incumbent record is unchanged', 'receipt': receipt, 'saved': snapshot(library)}
            entry['receipt'] = confirm(env, scenario['token'], library, 'y', add_alias)
        elif scenario['kind'] == 'ambiguous':
            entry['receipt'] = confirm(env, scenario['token'], library, 'n')
        else:
            entry['receipt'] = cli(env, 'rm', scenario['token'], '--yes')
        entry['after'] = snapshot(library)
        entry['afterTree'] = tree(directory)
        receipt, after = entry['receipt'], entry['after']
        text = receipt.get('transcript', receipt.get('stdout', '') + receipt.get('stderr', ''))
        if scenario['kind'] == 'ambiguous':
            checks.update({'refusedBeforeConfirmation': receipt['status'] != 0 and receipt.get('canonicalQuestion') is None, 'actionableAmbiguityNotLockOrMissing': ambiguity_diagnostic(text, scenario['token']), 'noRemovalAck': 'Removed ' not in text, 'exactLibraryBytesMtimeInode': after is not None and all(after[k] == entry['before'][k] for k in ['text', 'mtimeNs', 'inode']), 'exactTree': entry['beforeTree'] == entry['afterTree']})
        elif scenario['kind'] == 'pending':
            mutation = receipt.get('interleaving') or {}
            before_release = receipt.get('beforeRelease')
            old = next(p for p in backup['data']['prompts'] if p['id'] == 'shared-address')
            records = (before_release or {}).get('value', {}).get('prompts', [])
            incumbent = next((p for p in records if p['id'] == 'shared-address'), None)
            added = next((p for p in records if p['id'] == 'command-owner'), None)
            checks.update({'realCanonicalQuestion': receipt.get('canonicalQuestion') == '/record-a', 'actualAuthoringSucceeded': mutation.get('receipt', {}).get('status') == 0 and added is not None and '/shared-address' in added['aliases'], 'incumbentAuthoredHistoryUnchanged': incumbent == old, 'affirmativePrivateAnswer': receipt.get('answer') == 'y', 'refusedNewAmbiguity': receipt['status'] != 0 and ambiguity_diagnostic(text, scenario['token']), 'noRemovalAck': 'Removed ' not in text, 'exactLatestBytesMtimeInode': before_release is not None and after is not None and all(after[k] == before_release[k] for k in ['text', 'mtimeNs', 'inode']), 'allLatestHistorySettingsExact': before_release is not None and after is not None and after['value'] == before_release['value']})
        else:
            checks.update({'ordinaryAliasSuccess': receipt['status'] == 0, 'canonicalAck': 'Removed /self-owner (self-owner)' in text, 'onlyUniqueOwnerRemoved': survives(entry['before'], after, 'self-owner'), 'unrelatedAmbiguityRemainsSupported': after is not None and any(p['id'] == 'shared-address' for p in after['value']['prompts']) and any('/shared-address' in p['aliases'] for p in after['value']['prompts'])})
        checks['sourceBackupUnchanged'] = backup_path.read_text() == backup_bytes
        entry['pass'] = all(checks.values())
except Exception as error:
    report['observerFailure'] = repr(error)
finally:
    for child in children:
        if child.poll() is None:
            child.terminate()
            try:
                child.wait(timeout=2)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait(timeout=2)
    for fd in descriptors:
        os.close(fd)
    shutil.rmtree(root)
    report['cleanup'] = {'ownedChildrenClosed': True, 'privatePtyDescriptorsClosed': True, 'ownedTemporaryFilesRemoved': not root.exists()}
report['passed'] = sum(bool(r.get('pass')) for r in report['results'])
report['total'] = len(scenarios)
report['assertionsPassed'] = sum(bool(v) for r in report['results'] for v in r.get('checks', {}).values())
report['assertionsTotal'] = sum(len(r.get('checks', {})) for r in report['results'])
Path(output).write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({key: report.get(key) for key in ['passed', 'total', 'assertionsPassed', 'assertionsTotal', 'observerFailure']}))
