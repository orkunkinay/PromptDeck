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
root = Path(tempfile.mkdtemp(prefix='pd080-independent-'))
deadline = time.monotonic() + 90
children, descriptors = set(), set()
report = {'evidenceType': 'synthetic actual packaged CLI; private child PTY only', 'source': str(source), 'revision': revision, 'cliSha256': expected_sha, 'python': sys.version, 'results': [], 'observers': {}, 'artifacts': {}}
for name in ['run.py', 'scenarios.json']:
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


def prompt(identifier, command, aliases=()):
    stamp = '2026-01-01T00:00:00.000Z'
    return {'id': identifier, 'command': command, 'title': 'Synthetic ' + identifier, 'aliases': list(aliases), 'tags': ['holdout'], 'description': 'Owned whole-record scope fixture', 'body': 'CURRENT ' + identifier, 'defaultVersionId': 'v2', 'versions': [{'id': version, 'promptId': identifier, 'label': version, 'content': ('OLD ' if version == 'v1' else 'CURRENT ') + identifier, 'changelog': 'Fixture', 'createdAt': stamp, 'createdBy': 'local user', 'isDefault': version == 'v2'} for version in ['v1', 'v2']], 'variants': [{'id': identifier + '-brief', 'promptId': identifier, 'name': 'Brief', 'suffix': 'brief', 'content': 'VARIANT ' + identifier, 'description': '', 'createdAt': stamp, 'updatedAt': stamp}], 'variables': {}, 'createdAt': stamp, 'updatedAt': stamp, 'usageCount': 7, 'useCount': 7}


def fixture(rows):
    return {'kind': 'promptdeck.library', 'schemaVersion': 1, 'updatedAt': '2026-01-01T00:00:00.000Z', 'prompts': rows, 'settings': {'schemaVersion': 1, 'theme': 'dark', 'trigger': '%%', 'insertionMode': 'prefer-direct', 'disabledHosts': [], 'favoritePromptIdsByHost': {}, 'rememberVariableValues': True, 'telemetryEnabled': False}}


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


try:
    for scenario in scenarios:
        directory = root / scenario['id']
        directory.mkdir(mode=0o700)
        library = directory / ('future/library.json' if scenario.get('absent') else 'library.json')
        env = {**os.environ, 'PROMPTDECK_LIBRARY': str(library), 'TMPDIR': str(directory), 'EDITOR': '/usr/bin/false', 'VISUAL': '/usr/bin/false'}
        entry = {'id': scenario['id'], 'scenario': scenario}
        report['results'].append(entry)
        if not scenario.get('absent'):
            rows = [prompt('legacy', '/legacy'), prompt('legacy:v2', '/whole-literal'), prompt('scope-other', '/scope-other')]
            if scenario.get('stale'):
                rows = [prompt('base-owner', '/base-owner', ['/handoff']), prompt('literal-a', '/literal-a', ['/handoff:literal']), prompt('literal-b', '/literal-b'), prompt('scope-other', '/scope-other')]
            library.write_text(json.dumps(fixture(rows), indent=2) + '\n')
            library.chmod(0o600)
        entry['before'] = snapshot(library)
        entry['beforeTree'] = tree(directory)
        interleave = None
        if scenario.get('stale'):
            def transfer():
                receipts = [cli(env, 'edit', '/literal-a', '--alias', '/retained-a'), cli(env, 'edit', '/literal-b', '--alias', '/handoff:literal')]
                return {'setup': 'Actual independent CLI alias edits while child rm waits', 'receipts': receipts, 'saved': snapshot(library)}
            interleave = transfer
        entry['receipt'] = confirm(env, scenario['token'], library, 'n' if scenario.get('noOwner') else 'y', interleave)
        entry['after'] = snapshot(library)
        entry['afterTree'] = tree(directory)
        receipt, after = entry['receipt'], entry['after']
        named = receipt['canonicalQuestion'] == scenario.get('canonical')
        if scenario.get('noOwner'):
            entry['checks'] = {'nonzero': receipt['status'] != 0, 'noConfirmation': receipt['canonicalQuestion'] is None, 'suppliedTargetNamed': scenario['token'] in receipt['transcript'], 'wholeAddressGuidance': bool(re.search(r'whole|suffix|version|variant', receipt['transcript'], re.I)), 'noInitialization': after is None and entry['beforeTree'] == entry['afterTree']}
        elif scenario.get('seedSuccess'):
            before_answer = receipt['beforeAnswer']
            owner = next((p for p in (before_answer or {}).get('value', {}).get('prompts', []) if p['command'] == scenario['canonical']), None)
            entry['checks'] = {'canonicalNamed': named, 'actualOwnerBeforeAffirmation': owner is not None, 'successful': receipt['status'] == 0, 'allOtherSeedsAndSettingsExact': owner is not None and survives(before_answer, after, owner['id']), 'removedAck': 'Removed ' + scenario['canonical'] in receipt['transcript']}
        elif scenario.get('stale'):
            mutation = receipt.get('interleaving') or {}
            before_release = receipt.get('beforeRelease')
            values = (before_release or {}).get('value', {}).get('prompts', [])
            by_id = {p['id']: p for p in values}
            entry['checks'] = {'canonicalNamedLiteralA': named, 'literalOwnerBeforeQuestion': any(p['id'] == 'literal-a' and scenario['token'] in p['aliases'] for p in (receipt.get('beforeAnswer') or {}).get('value', {}).get('prompts', [])), 'actualAliasTransferSucceeded': len(mutation.get('receipts', [])) == 2 and all(x['status'] == 0 for x in mutation['receipts']) and scenario['token'] not in by_id.get('literal-a', {}).get('aliases', []) and scenario['token'] in by_id.get('literal-b', {}).get('aliases', []), 'refusedStale': receipt['status'] != 0 and 'changed since confirmation' in receipt['transcript'], 'noRemovalAck': 'Removed ' not in receipt['transcript'], 'exactPostTransferBytesMtimeInode': before_release is not None and after is not None and all(after[key] == before_release[key] for key in ['text', 'mtimeNs', 'inode']), 'allSavedHistorySettingsExact': before_release is not None and after is not None and after['value'] == before_release['value']}
        else:
            entry['checks'] = {'canonicalNamedLiteral': named, 'literalExistsAtQuestion': any(p['id'] == scenario['removedId'] for p in (receipt.get('beforeAnswer') or {}).get('value', {}).get('prompts', [])), 'successful': receipt['status'] == 0, 'exactSurvivingBaseHistoryAndSettings': survives(entry['before'], after, scenario['removedId']), 'removedLiteralAck': 'Removed /whole-literal (legacy:v2)' in receipt['transcript']}
        entry['pass'] = all(entry['checks'].values())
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
