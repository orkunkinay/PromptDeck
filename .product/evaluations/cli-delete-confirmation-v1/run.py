import errno
import hashlib
import json
import os
from pathlib import Path
import pty
import select
import shutil
import subprocess
import sys
import tempfile
import time

source, revision, node, output = sys.argv[1:5]
binary = str(Path(source).resolve() / 'bin' / 'promptdeck.mjs')
here = Path(__file__).resolve().parent
scenario_bytes = (here / 'scenarios.json').read_bytes()
scenarios = json.loads(scenario_bytes)
root = Path(tempfile.mkdtemp(prefix='pd-cli-delete-fixed-'))
results = []
process = None
master = None
slave = None
expected_prompt = b'Delete /delete-owned? [y/N] '

def cli(env, *arguments):
    receipt = subprocess.run([node, binary, *arguments], env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10)
    return {'args': list(arguments), 'status': receipt.returncode, 'stdout': receipt.stdout, 'stderr': receipt.stderr}

def snapshot(library):
    if not library.exists():
        return {'exists': False}
    text = library.read_text()
    return {'exists': True, 'bytes': text, 'value': json.loads(text), 'mtimeNs': str(library.stat().st_mtime_ns)}

def find(state, command):
    return next((record for record in state['value']['prompts'] if record['command'] == command), None)

def read_terminal(fd, timeout):
    if not select.select([fd], [], [], timeout)[0]:
        return b''
    try:
        return os.read(fd, 65536)
    except OSError as error:
        if error.errno == errno.EIO:
            return b''
        raise

def terminal_operation(env, library, explicit_yes=False, answer=b'yes\n', mutate=None):
    global process, master, slave
    before_start = snapshot(library)
    master, slave = pty.openpty()
    args = ['rm', '/delete-owned'] + (['--yes'] if explicit_yes else [])
    process = subprocess.Popen([node, binary, *args], env=env, stdin=slave, stdout=slave, stderr=slave, close_fds=True)
    os.close(slave)
    slave = None
    transcript = b''
    before_prompt = None
    mutations = []
    answers = []
    if not explicit_yes:
        deadline = time.monotonic() + 10
        while expected_prompt not in transcript:
            transcript += read_terminal(master, 0.05)
            if process.poll() is not None:
                raise RuntimeError('CLI exited before actual TTY confirmation: ' + transcript.decode(errors='replace'))
            if time.monotonic() > deadline:
                raise RuntimeError('Actual TTY confirmation was not emitted')
        before_prompt = transcript.decode(errors='replace')
        mutations = mutate() if mutate else []
    before_reply = before_start if explicit_yes else snapshot(library)
    if not explicit_yes:
        written = os.write(master, answer)
        if written != len(answer):
            raise RuntimeError('Owned child TTY answer was not fully written')
        answers.append({'text': answer.decode(), 'bytesWritten': written})
    deadline = time.monotonic() + 10
    timed_out = False
    while process.poll() is None:
        transcript += read_terminal(master, 0.05)
        if time.monotonic() > deadline:
            timed_out = True
            process.terminate()
            break
    try:
        status = process.wait(timeout=3)
    except subprocess.TimeoutExpired:
        process.kill()
        status = process.wait(timeout=3)
    for unused in range(8):
        data = read_terminal(master, 0.02)
        if not data:
            break
        transcript += data
    process = None
    os.close(master)
    master = None
    text = transcript.decode(errors='replace')
    return {'args': args, 'nativeTTY': True, 'emittedBeforeMutation': before_prompt, 'mutations': mutations, 'beforeReply': before_reply, 'answers': answers, 'status': status, 'terminalOutput': text, 'confirmationCount': text.count(expected_prompt.decode()), 'timedOut': timed_out}

try:
    for scenario in scenarios:
        directory = root / scenario['id']
        directory.mkdir(mode=0o700)
        scratch = directory / 'scratch'
        scratch.mkdir(mode=0o700)
        library = directory / 'library.json'
        env = {**os.environ, 'PROMPTDECK_LIBRARY': str(library), 'TMPDIR': str(scratch), 'EDITOR': '', 'VISUAL': ''}
        setup = [cli(env, 'add', '/delete-owned', '--title', 'Original delete title', '--content', 'ORIGINAL-DELETE-BODY\n'), cli(env, 'add', '/delete-other', '--title', 'Other saved title', '--content', 'OTHER-SAVED-BODY\n')]
        if any(receipt['status'] != 0 for receipt in setup):
            raise RuntimeError('Synthetic fixture did not initialize')
        before = snapshot(library)
        def mutate():
            mode = scenario.get('mutation')
            if mode == 'edit':
                return [cli(env, 'edit', '/delete-owned', '--title', 'Completed later title', '--content', 'COMPLETED-LATER-BODY\n', '--alias', '/completed-later')]
            if mode == 'replace':
                return [cli(env, 'rm', '/delete-owned', '--yes'), cli(env, 'add', '/delete-owned', '--title', 'Recreated same command', '--content', 'RECREATED-EXACT-BODY\n')]
            if mode == 'unrelated':
                return [cli(env, 'edit', '/delete-other', '--title', 'Other completed title', '--content', 'OTHER-COMPLETED-BODY\n')]
            return []
        if scenario.get('noninteractive'):
            receipt = cli(env, 'rm', '/delete-owned')
            operation = {**receipt, 'nativeTTY': False, 'mutations': [], 'beforeReply': before, 'answers': [], 'confirmationCount': receipt['stderr'].count(expected_prompt.decode()), 'timedOut': False}
        else:
            operation = terminal_operation(env, library, scenario.get('yes', False), scenario.get('answer', 'yes\n').encode(), mutate)
        after = snapshot(library)
        before_reply = operation['beforeReply']
        expected_count = 0 if scenario.get('yes') or scenario.get('noninteractive') else 1
        checks = {
            'exactConfirmationCount': operation['confirmationCount'] == expected_count,
            'singleOrNoAnswer': len(operation['answers']) == expected_count,
            'noWaitingRetry': not operation['timedOut'],
            'mutationCompleted': all(receipt['status'] == 0 for receipt in operation['mutations']),
            'settingsExact': before_reply['value']['settings'] == after['value']['settings'],
            'unrelatedRecordsExact': [p for p in before_reply['value']['prompts'] if p['command'] != '/delete-owned'] == [p for p in after['value']['prompts'] if p['command'] != '/delete-owned']
        }
        if expected_count:
            checks['nativePromptBeforeMutation'] = expected_prompt.decode() in operation['emittedBeforeMutation']
        if scenario.get('conflict'):
            text = operation['terminalOutput'].lower()
            checks['nonzeroConflict'] = operation['status'] != 0
            checks['actionableReview'] = any(word in text for word in ['changed', 'conflict', 'stale', 'review', 'confirm again'])
            checks['libraryBytesExact'] = before_reply['bytes'] == after['bytes']
            checks['libraryNotTouched'] = before_reply['mtimeNs'] == after['mtimeNs']
            checks['currentRecordExact'] = find(before_reply, '/delete-owned') == find(after, '/delete-owned')
            if scenario.get('mutation') == 'replace':
                checks['equalIdRecreationPrecondition'] = find(before, '/delete-owned')['id'] == find(before_reply, '/delete-owned')['id'] and find(before, '/delete-owned') != find(before_reply, '/delete-owned')
        elif scenario.get('answer') == 'no\n':
            checks['cancelSuccess'] = operation['status'] == 0
            checks['cancelBytesExact'] = before_reply['bytes'] == after['bytes']
            checks['cancelNotTouched'] = before_reply['mtimeNs'] == after['mtimeNs']
        else:
            checks['success'] = operation['status'] == 0
            checks['onlyTargetRemoved'] = find(after, '/delete-owned') is None and len(after['value']['prompts']) == len(before_reply['value']['prompts']) - 1
        record = {'id': scenario['id'], 'boundary': 'owned private child pty only; no physical or global input, visible terminal, clipboard or user library', 'setup': setup, 'before': before, 'operation': operation, 'after': after, 'checks': checks}
        if scenario.get('freshConfirmation'):
            if find(after, '/delete-owned') is not None:
                fresh = terminal_operation(env, library)
                after_fresh = snapshot(library)
                checks['explicitFreshConfirmation'] = fresh['status'] == 0 and fresh['confirmationCount'] == 1 and len(fresh['answers']) == 1 and find(after_fresh, '/delete-owned') is None
                record['explicitFresh'] = {'operation': fresh, 'after': after_fresh}
            else:
                checks['explicitFreshConfirmation'] = False
        record['pass'] = all(checks.values())
        record['remainingFiles'] = sorted(str(path.relative_to(directory)) for path in directory.rglob('*') if path.is_file())
        results.append(record)
        Path(output).write_text(json.dumps({'revision': revision, 'incomplete': True, 'results': results}, indent=2) + '\n')
    report = {'evidenceType': 'synthetic actual packaged CLI and owned private child TTY', 'revision': revision, 'source': str(Path(source).resolve()), 'python': sys.version, 'node': subprocess.run([node, '--version'], capture_output=True, text=True, check=True).stdout.strip(), 'binarySha256': hashlib.sha256(Path(binary).read_bytes()).hexdigest(), 'runnerSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), 'scenarioSha256': hashlib.sha256(scenario_bytes).hexdigest(), 'passed': sum(record['pass'] for record in results), 'total': len(results), 'results': results}
    Path(output).write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'passed': report['passed'], 'total': report['total'], 'results': [{'id': record['id'], 'checks': record['checks']} for record in results]}))
finally:
    if process is not None and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=3)
    if slave is not None:
        os.close(slave)
    if master is not None:
        os.close(master)
    shutil.rmtree(root)
