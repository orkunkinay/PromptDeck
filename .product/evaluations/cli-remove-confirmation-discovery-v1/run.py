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
root = Path(tempfile.mkdtemp(prefix='pd-cli-confirmation-'))
results = []
process = None
master = None
slave = None

def cli(env, *arguments):
    receipt = subprocess.run([node, binary, *arguments], env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10)
    return {'args': list(arguments), 'status': receipt.returncode, 'stdout': receipt.stdout, 'stderr': receipt.stderr}

def snapshot(library):
    text = library.read_text()
    return {'bytes': text, 'value': json.loads(text)}

def find(state, command):
    return next((record for record in state['value']['prompts'] if record['command'] == command), None)

def terminal_read(fd, timeout):
    if not select.select([fd], [], [], timeout)[0]:
        return b''
    try:
        return os.read(fd, 65536)
    except OSError as error:
        if error.errno == errno.EIO:
            return b''
        raise

try:
    for mode in ['ordinary-confirm', 'ordinary-cancel', 'edited-while-confirming', 'replaced-while-confirming']:
        directory = root / mode
        directory.mkdir(mode=0o700)
        library = directory / 'library.json'
        scratch = directory / 'scratch'
        scratch.mkdir(mode=0o700)
        env = {**os.environ, 'PROMPTDECK_LIBRARY': str(library), 'TMPDIR': str(scratch), 'EDITOR': '', 'VISUAL': ''}
        setup = [cli(env, 'add', '/confirm-owned', '--title', 'Original confirmed title', '--content', 'ORIGINAL-CONFIRMED-BODY\n'), cli(env, 'add', '/confirm-other', '--title', 'Other saved record', '--content', 'OTHER-SAVED-BODY\n')]
        if any(receipt['status'] != 0 for receipt in setup):
            raise RuntimeError('Synthetic setup failed')
        before = snapshot(library)
        master, slave = pty.openpty()
        process = subprocess.Popen([node, binary, 'rm', '/confirm-owned'], env=env, stdin=slave, stdout=slave, stderr=slave, close_fds=True)
        os.close(slave)
        slave = None
        transcript = b''
        deadline = time.monotonic() + 10
        expected = b'Delete /confirm-owned? [y/N] '
        while expected not in transcript:
            transcript += terminal_read(master, 0.05)
            if process.poll() is not None:
                raise RuntimeError('CLI exited before its TTY confirmation: ' + transcript.decode(errors='replace'))
            if time.monotonic() > deadline:
                raise RuntimeError('Actual TTY confirmation was not emitted')
        emitted_prompt = transcript.decode(errors='replace')
        mutations = []
        if mode == 'edited-while-confirming':
            mutations = [cli(env, 'edit', '/confirm-owned', '--title', 'Completed newer title', '--content', 'COMPLETED-NEWER-BODY\n', '--alias', '/completed-alias')]
        elif mode == 'replaced-while-confirming':
            mutations = [cli(env, 'rm', '/confirm-owned', '--yes'), cli(env, 'add', '/confirm-owned', '--title', 'New replacement title', '--content', 'NEW-REPLACEMENT-BODY\n')]
        if any(receipt['status'] != 0 for receipt in mutations):
            raise RuntimeError('Actual competing CLI did not complete successfully')
        before_reply = snapshot(library)
        answer = b'no\n' if mode == 'ordinary-cancel' else b'yes\n'
        written = os.write(master, answer)
        if written != len(answer):
            raise RuntimeError('Synthetic child PTY answer was not fully written')
        deadline = time.monotonic() + 10
        while process.poll() is None:
            transcript += terminal_read(master, 0.05)
            if time.monotonic() > deadline:
                raise RuntimeError('Owned TTY child did not complete')
        status = process.wait()
        for unused in range(8):
            data = terminal_read(master, 0.02)
            if not data:
                break
            transcript += data
        process = None
        os.close(master)
        master = None
        after = snapshot(library)
        original = find(before, '/confirm-owned')
        current_before_reply = find(before_reply, '/confirm-owned')
        record = {
            'mode': mode, 'setup': setup,
            'boundary': 'private pty.openpty child terminal only; answer os.write to its master fd after native prompt bytes; no global input or graphical application',
            'promptBeforeMutation': emitted_prompt,
            'before': before, 'competing': mutations, 'beforeReply': before_reply,
            'answer': answer.decode(), 'answerBytesWritten': written,
            'receipt': {'status': status, 'terminalOutput': transcript.decode(errors='replace')},
            'after': after,
            'originalTarget': original, 'targetAtConfirmationReply': current_before_reply,
            'observations': {
                'nativePromptEmittedBeforeMutation': expected in emitted_prompt.encode(),
                'competingCompletedBeforeReply': all(receipt['status'] == 0 for receipt in mutations),
                'targetPresentAfterReply': find(after, '/confirm-owned') is not None,
                'targetChangedBeforeReply': original != current_before_reply,
                'recordIdReused': original['id'] == current_before_reply['id'],
                'cancelPreservesExactBytes': before_reply['bytes'] == after['bytes'] if mode == 'ordinary-cancel' else None,
                'settingsExact': before_reply['value']['settings'] == after['value']['settings'],
                'otherRecordsExact': [p for p in before_reply['value']['prompts'] if p['command'] != '/confirm-owned'] == [p for p in after['value']['prompts'] if p['command'] != '/confirm-owned'],
                'remainingFiles': sorted(str(path.relative_to(directory)) for path in directory.rglob('*') if path.is_file())
            }
        }
        results.append(record)
        Path(output).write_text(json.dumps({'revision': revision, 'incomplete': True, 'results': results}, indent=2) + '\n')
    report = {
        'evidenceType': 'synthetic actual packaged CLI with owned private TTY confirmation',
        'revision': revision, 'source': str(Path(source).resolve()),
        'node': subprocess.run([node, '--version'], capture_output=True, text=True, check=True).stdout.strip(),
        'python': sys.version,
        'binarySha256': hashlib.sha256(Path(binary).read_bytes()).hexdigest(),
        'runnerSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'results': results
    }
    Path(output).write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps([{'mode': item['mode'], 'status': item['receipt']['status'], 'observations': item['observations']} for item in results]))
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
