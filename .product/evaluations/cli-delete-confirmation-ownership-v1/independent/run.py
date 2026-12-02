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

source, revision, node, output = sys.argv[1:5]
source = Path(source).resolve()
here = Path(__file__).resolve().parent
binary = source / 'bin/promptdeck.mjs'
observer = here / 'write-observer.cjs'
scenarios = json.loads((here / 'scenarios.json').read_text())
root = Path(tempfile.mkdtemp(prefix='pd048-independent-'))
results = []
children = set()
descriptors = set()
report = None


def cli(env, *arguments):
    result = subprocess.run(
        [node, str(binary), *arguments], env=env,
        stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10
    )
    return {'args': list(arguments), 'status': result.returncode,
            'stdout': result.stdout, 'stderr': result.stderr}


def snapshot(library):
    if not library.exists():
        return None
    raw = library.read_bytes()
    return {'text': raw.decode(), 'sha256': hashlib.sha256(raw).hexdigest(),
            'value': json.loads(raw)}


def prompt(state, command):
    if state is None:
        return None
    return next((row for row in state['value']['prompts'] if row['command'] == command), None)


def recorded_writes(filename):
    if not filename.exists():
        return []
    return [json.loads(line) for line in filename.read_text().splitlines() if line.strip()]


def read_terminal(fd, timeout):
    if not select.select([fd], [], [], timeout)[0]:
        return b''
    try:
        return os.read(fd, 65536)
    except OSError as error:
        if error.errno == errno.EIO:
            return b''
        raise


def open_confirmation(env, token, canonical, writes):
    master, slave = pty.openpty()
    descriptors.update([master, slave])
    process = subprocess.Popen(
        [node, '--require', str(observer), str(binary), 'rm', token],
        env={**env, 'PD048_WRITES': str(writes)},
        stdin=slave, stdout=slave, stderr=slave, close_fds=True
    )
    children.add(process)
    os.close(slave)
    descriptors.remove(slave)
    expected = ('Delete ' + canonical + '? [y/N] ').encode()
    transcript = b''
    deadline = time.monotonic() + 10
    while expected not in transcript:
        transcript += read_terminal(master, 0.05)
        if process.poll() is not None:
            raise RuntimeError('CLI left before expected canonical confirmation: ' + transcript.decode(errors='replace'))
        if time.monotonic() > deadline:
            raise RuntimeError('Owned PTY confirmation timeout')
    return {'process': process, 'master': master, 'expected': expected,
            'transcript': transcript, 'emitted': transcript.decode(errors='replace')}


def affirm(terminal):
    answer = b'yes\n'
    written = os.write(terminal['master'], answer)
    if written != len(answer):
        raise RuntimeError('Owned child PTY affirmative response incomplete')
    process = terminal['process']
    transcript = terminal['transcript']
    deadline = time.monotonic() + 10
    while process.poll() is None:
        transcript += read_terminal(terminal['master'], 0.05)
        if time.monotonic() > deadline:
            raise RuntimeError('Owned PTY CLI did not finish after one answer')
    status = process.wait()
    while True:
        remaining = read_terminal(terminal['master'], 0.02)
        if not remaining:
            break
        transcript += remaining
    children.remove(process)
    os.close(terminal['master'])
    descriptors.remove(terminal['master'])
    return {'status': status, 'output': transcript.decode(errors='replace'),
            'answerBytesWritten': written, 'oneAnswer': answer.decode(),
            'confirmationCount': transcript.count(terminal['expected'])}


try:
    for index, scenario in enumerate(scenarios):
        directory = root / str(index)
        directory.mkdir(mode=0o700)
        scratch = directory / 'scratch'
        scratch.mkdir(mode=0o700)
        library = directory / 'library.json'
        writes = directory / 'writes.jsonl'
        env = {**os.environ, 'PROMPTDECK_LIBRARY': str(library),
               'PD048_LIBRARY': str(library), 'TMPDIR': str(scratch),
               'EDITOR': '', 'VISUAL': ''}
        setup = [
            cli(env, 'add', '/delete-origin', '--title', 'Independent confirmed origin',
                '--content', 'ORIGIN-BODY\n', '--alias', '/handoff'),
            cli(env, 'add', '/delete-other', '--title', 'Independent other record',
                '--content', 'OTHER-BODY\n')
        ]
        if any(item['status'] != 0 for item in setup):
            raise RuntimeError('Independent PTY fixture setup failed')
        initial = snapshot(library)
        terminal = open_confirmation(env, scenario['token'], '/delete-origin', writes)
        external = []
        if scenario['external'] == 'alias-handoff':
            external = [
                cli(env, 'edit', '/delete-origin', '--alias', '/origin-only', '--minor'),
                cli(env, 'edit', '/delete-other', '--alias', '/handoff', '--minor')
            ]
        elif scenario['external'] == 'remove':
            external = [cli(env, 'rm', '/delete-origin', '--yes')]
        elif scenario['external'] == 'unlink-library':
            library.unlink()
            external = [{'controlledFixture': 'whole synthetic library removed after canonical confirmation'}]
        else:
            external = [cli(env, 'edit', '/delete-other', '--content', 'UNRELATED-COMPLETED-BODY\n',
                            '--title', 'Unrelated completed title')]
            current = json.loads(library.read_text())
            target = next(row for row in current['prompts'] if row['command'] == '/delete-origin')
            target.update({'usageCount': 19, 'useCount': 14, 'lastUsedAt': '2026-12-02T12:00:00.000Z'})
            library.write_text(json.dumps(current, indent=2) + '\n')
            external.append({'controlledFixture': 'usage-only counter/recency assignment to original owner'})
        before_reply = snapshot(library)
        receipt = affirm(terminal)
        after = snapshot(library)
        observed_writes = recorded_writes(writes)
        checks = {
            'canonicalOwnerDisplayed': 'Delete /delete-origin? [y/N] ' in terminal['emitted'],
            'externalOperationsComplete': all(item.get('status', 0) == 0 for item in external),
            'oneConfirmationAndAnswer': receipt['confirmationCount'] == 1 and receipt['answerBytesWritten'] == 4
        }
        if scenario['conflict']:
            checks['rejectedStaleConfirmation'] = receipt['status'] != 0
            checks['reviewGuidance'] = bool(re.search(r'review|confirm.*again|retry|reopen', receipt['output'], re.I))
            checks['exactSavedBytesOrAbsence'] = before_reply == after
            checks['zeroSavedMutations'] = not any(item['phase'] == 'committed' for item in observed_writes)
        else:
            before_records = [row for row in before_reply['value']['prompts'] if row['command'] != '/delete-origin']
            checks['acknowledgedConfirmedRemoval'] = receipt['status'] == 0 and 'Removed /delete-origin' in receipt['output']
            checks['targetRemovedOnly'] = prompt(after, '/delete-origin') is None and after['value']['prompts'] == before_records
            checks['settingsExact'] = after['value']['settings'] == before_reply['value']['settings']
            checks['oneSavedMutation'] = sum(item['phase'] == 'committed' for item in observed_writes) == 1
        recovery = None
        if scenario.get('fresh'):
            if receipt['status'] != 0:
                fresh_writes = directory / 'fresh-writes.jsonl'
                fresh_terminal = open_confirmation(env, '/handoff', '/delete-other', fresh_writes)
                fresh_before = snapshot(library)
                fresh_receipt = affirm(fresh_terminal)
                fresh_after = snapshot(library)
                recovery = {'emitted': fresh_terminal['emitted'], 'receipt': fresh_receipt,
                            'before': fresh_before, 'after': fresh_after,
                            'writes': recorded_writes(fresh_writes)}
                checks['freshConfirmationTargetsCurrentAliasOwner'] = fresh_receipt['status'] == 0 and fresh_receipt['confirmationCount'] == 1 and 'Removed /delete-other' in fresh_receipt['output']
                checks['freshConfirmationPreservesOriginalOwner'] = prompt(fresh_after, '/delete-origin') == prompt(fresh_before, '/delete-origin') and prompt(fresh_after, '/delete-other') is None
                checks['freshPreservesOtherRecordsSettings'] = fresh_after['value']['prompts'] == [row for row in fresh_before['value']['prompts'] if row['command'] != '/delete-other'] and fresh_after['value']['settings'] == fresh_before['value']['settings']
            else:
                checks['freshConfirmationTargetsCurrentAliasOwner'] = False
                checks['freshConfirmationPreservesOriginalOwner'] = False
                checks['freshPreservesOtherRecordsSettings'] = False
        results.append({'id': scenario['id'], 'checks': checks, 'pass': all(checks.values()),
                        'setup': setup, 'initial': initial, 'promptBeforeMutation': terminal['emitted'],
                        'external': external, 'beforeReply': before_reply, 'receipt': receipt,
                        'after': after, 'writes': observed_writes, 'recovery': recovery})
        Path(output).write_text(json.dumps({'revision': revision, 'incomplete': True, 'results': results}, indent=2) + '\n')
    report = {'evidenceType': 'synthetic actual built CLI confirmation in owned private pseudoterminal',
              'source': str(source), 'revision': revision, 'python': sys.version,
              'results': results, 'passed': sum(item['pass'] for item in results), 'total': len(results)}
except Exception as error:
    report = {'evidenceType': 'synthetic actual built CLI confirmation in owned private pseudoterminal',
              'source': str(source), 'revision': revision, 'incomplete': True,
              'error': repr(error), 'results': results}
finally:
    for child in children:
        if child.poll() is None:
            child.terminate()
            try:
                child.wait(timeout=3)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait(timeout=3)
    for fd in descriptors:
        os.close(fd)
    shutil.rmtree(root)
    report['temporaryFilesRemoved'] = True
    report['scripts'] = {name: hashlib.sha256((here / name).read_bytes()).hexdigest()
                         for name in ['run.py', 'write-observer.cjs', 'scenarios.json']}
    report['artifacts'] = {name: hashlib.sha256((source / name).read_bytes()).hexdigest()
                           for name in ['bin/promptdeck.mjs', 'src/cli/run.ts', 'src/core/library.ts', 'src/core/fileStore.ts']}
    Path(output).write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'output': output, 'passed': report.get('passed'), 'total': report.get('total'),
                  'incomplete': report.get('incomplete'), 'error': report.get('error')}))
