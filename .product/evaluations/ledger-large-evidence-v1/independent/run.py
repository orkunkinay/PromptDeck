import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time

source, revision, node, output = sys.argv[1:5]
source = Path(source).resolve()
here = Path(__file__).resolve().parent
specification = json.loads((here / 'scenarios.json').read_text())
script = (source / 'scripts/product-rsi.mjs').read_bytes()
real_git = shutil.which('git')
temporary = Path(tempfile.mkdtemp(prefix='pd066ind-'))
results = []
report = None
main_root = here.parents[3]
fixture_env = dict(os.environ)
for key, suffix in [('user.name', 'NAME'), ('user.email', 'EMAIL')]:
    identity = subprocess.run([real_git, 'config', key], cwd=main_root,
                              capture_output=True, check=True).stdout.decode().strip()
    fixture_env['GIT_AUTHOR_' + suffix] = identity
    fixture_env['GIT_COMMITTER_' + suffix] = identity


def digest(payload):
    return hashlib.sha256(payload).hexdigest()


def git(repo, *args):
    return subprocess.run([real_git, *args], cwd=repo, env=fixture_env,
                          stdin=subprocess.DEVNULL, capture_output=True, check=True).stdout


def empty():
    return {'version': 1, 'defaults': {'minutes': 45, 'iterations': 2},
            'sessions': [], 'completed': [], 'active': None}


def write_state(repo, state):
    (repo / '.product/rsi/state.json').write_text(json.dumps(state, indent=2) + '\n')


def active(checkpoints):
    state = empty()
    state['active'] = {'id': 'isolated-large-evidence', 'checkpoints': checkpoints}
    return state


def checkpoint(reference, path, checksum, phase='remember'):
    return {'phase': phase, 'revision': reference, 'evidence': path, 'sha256': checksum}


def fingerprint(repo):
    state = repo / '.product/rsi/state.json'
    lock = repo / '.git/promptdeck-rsi.lock'
    return {'stateSha256': digest(state.read_bytes()),
            'head': git(repo, 'rev-parse', 'HEAD').decode().strip(),
            'gitStatusSha256': digest(git(repo, 'status', '--porcelain=v1', '-z')),
            'lockBytes': lock.read_bytes().hex() if lock.exists() else None,
            'scratch': sorted(path.name for path in state.parent.glob('state.json.*.tmp'))}


def invoke(repo, *args, env=None):
    start = time.monotonic()
    child = subprocess.Popen([node, str(repo / 'scripts/product-rsi.mjs'), *args],
                             cwd=repo, env=env or fixture_env, stdin=subprocess.DEVNULL,
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
    timeout = False
    try:
        stdout, stderr = child.communicate(timeout=specification['observerSeconds'])
    except subprocess.TimeoutExpired:
        timeout = True
        os.killpg(child.pid, signal.SIGTERM)
        try:
            stdout, stderr = child.communicate(timeout=1)
        except subprocess.TimeoutExpired:
            os.killpg(child.pid, signal.SIGKILL)
            stdout, stderr = child.communicate(timeout=1)
    return {'pid': child.pid, 'arguments': list(args), 'status': child.returncode, 'stdout': stdout.decode(errors='replace'),
            'stderr': stderr.decode(errors='replace'), 'observerTimeout': timeout,
            'elapsedSeconds': time.monotonic() - start}


def check(repo, name, checkpoints, expect_pass=False, resource=False):
    write_state(repo, active(checkpoints))
    before = fingerprint(repo)
    receipt = invoke(repo, 'check')
    after = fingerprint(repo)
    checks = {'expectedOutcome': receipt['status'] == 0 if expect_pass else receipt['status'] != 0,
              'boundedWithoutObserverKill': not receipt['observerTimeout'],
              'readOnlyExact': before == after,
              'explicitReceipt': 'Ledger checks passed.' in receipt['stdout'] if expect_pass else bool(receipt['stderr'].strip())}
    if resource:
        checks['actionableResourceReason'] = bool(re.search(r'limit|large|size|bytes|MiB|bounded', receipt['stderr'], re.I))
    results.append({'id': name, 'checks': checks, 'pass': all(checks.values()),
                    'before': before, 'receipt': receipt, 'after': after})


def prepare_advance(repo):
    write_state(repo, empty())
    receipts = [invoke(repo, 'open', '5', '1'), invoke(repo, 'start', 'isolated-large-advance')]
    if any(row['status'] != 0 for row in receipts):
        raise RuntimeError('Actual ledger open/start failed')
    return receipts


def shim_closed(pid):
    for _ in range(20):
        state = subprocess.run(['ps', '-p', str(pid), '-o', 'stat='], capture_output=True).stdout.decode().strip()
        if not state or state.startswith('Z'):
            return {'closed': True, 'processState': state}
        time.sleep(0.01)
    return {'closed': False, 'processState': state}


try:
    repo = temporary / 'repo'
    repo.mkdir()
    git(repo, 'init', '-q')
    (repo / 'scripts').mkdir()
    (repo / 'scripts/product-rsi.mjs').write_bytes(script)
    (repo / '.product/rsi').mkdir(parents=True)
    (repo / '.product/evidence').mkdir()
    write_state(repo, empty())
    unusual = '.product/evidence/large Ω\twith\nline.bin'
    ordinary = '.product/evidence/large.bin'
    small = '.product/evidence/small.bin'
    over = '.product/evidence/over-support.bin'
    pattern = b'\x00\xff\x80\r\n' + b'f' * 64 + b' blob 999\n\x00tail\n'
    large = (pattern * ((specification['largeBytes'] // len(pattern)) + 1))[:specification['largeBytes']]
    oversized = (pattern * ((specification['supportBytes'] // len(pattern)) + 1))[:specification['supportBytes'] + 1]
    for path, payload in [(unusual, large), (ordinary, large), (small, b'small\x00\n'), (over, oversized)]:
        (repo / path).write_bytes(payload)
    git(repo, 'add', '-f', '--', 'scripts', '.product')
    git(repo, 'commit', '-q', '-m', 'Synthetic bounded large evidence snapshot')
    historical = git(repo, 'rev-parse', 'HEAD').decode().strip()

    setup = prepare_advance(repo)
    before = fingerprint(repo)
    receipt = invoke(repo, 'advance', 'remember', unusual)
    after = fingerprint(repo)
    state = json.loads((repo / '.product/rsi/state.json').read_text())
    recorded = (state.get('active') or {}).get('checkpoints', [])
    entry = recorded[0] if recorded else {}
    checks = {'advancePasses': receipt['status'] == 0,
              'recordsExactRevisionAndDigest': entry.get('revision') == historical and entry.get('sha256') == digest(large),
              'boundedWithoutObserverKill': not receipt['observerTimeout'],
              'ownedLockAndScratchClosed': after['lockBytes'] is None and after['scratch'] == []}
    results.append({'id': 'large-unusual-binary-advance', 'checks': checks, 'pass': all(checks.values()),
                    'setup': setup, 'before': before, 'receipt': receipt, 'after': after, 'recorded': entry})

    for path in [ordinary, unusual]:
        (repo / path).write_bytes(b'newer HEAD bytes\n')
    git(repo, 'add', '--', ordinary, unusual)
    git(repo, 'commit', '-q', '-m', 'Synthetic newer evidence head')
    for path in [ordinary, unusual]:
        (repo / path).write_bytes(b'changed uncommitted bytes\x00')
    check(repo, 'mixed-historical-large-small-check', [
        checkpoint(historical, ordinary, digest(large)),
        checkpoint(historical, small, digest(b'small\x00\n'), 'observe')], True)
    check(repo, 'repeated-large-wrong-second-digest', [
        checkpoint(historical, unusual, digest(large)),
        checkpoint(historical, unusual, digest(b'wrong digest'), 'observe')])
    check(repo, 'over-support-historical-check', [checkpoint(historical, over, digest(oversized))], resource=True)

    for path in [ordinary, unusual]:
        (repo / path).write_bytes(large)
    git(repo, 'add', '--', ordinary, unusual)
    git(repo, 'commit', '-q', '-m', 'Synthetic restored current large evidence')
    current = git(repo, 'rev-parse', 'HEAD').decode().strip()
    setup = prepare_advance(repo)
    before = fingerprint(repo)
    receipt = invoke(repo, 'advance', 'remember', over)
    after = fingerprint(repo)
    checks = {'overLimitRejected': receipt['status'] != 0,
              'actionableResourceReason': bool(re.search(r'limit|large|size|bytes|MiB|bounded', receipt['stderr'], re.I)),
              'boundedWithoutObserverKill': not receipt['observerTimeout'], 'exactStateGitAndCleanup': before == after}
    results.append({'id': 'over-support-advance', 'checks': checks, 'pass': all(checks.values()),
                    'setup': setup, 'before': before, 'receipt': receipt, 'after': after})

    fake = temporary / 'fake-bin'
    fake.mkdir()
    shutil.copyfile(here / 'git-child.py', fake / 'git')
    (fake / 'git').chmod(0o700)
    for mode, name in [('nonzero', 'nonzero-after-valid-large-stdout-advance'),
                       ('oversized', 'bounded-over-cap-child-advance'),
                       ('timeout', 'stalled-prefix-child-advance')]:
        setup = prepare_advance(repo)
        trace = temporary / (mode + '-trace.jsonl')
        env = {**fixture_env, 'PATH': str(fake) + os.pathsep + os.environ['PATH'],
               'PD066_REAL_GIT': real_git, 'PD066_VALID_SPEC': current + ':' + unusual,
               'PD066_CHILD_MODE': mode, 'PD066_TRACE': str(trace)}
        before = fingerprint(repo)
        receipt = invoke(repo, 'advance', 'remember', unusual, env=env)
        after = fingerprint(repo)
        child = json.loads(trace.read_text().splitlines()[-1]) if trace.exists() else None
        closure = shim_closed(child['pid']) if child else {'closed': False}
        observer_cleanup = None
        if child and not closure['closed']:
            try:
                os.kill(child['pid'], signal.SIGTERM)
            except ProcessLookupError:
                pass
            observer_cleanup = shim_closed(child['pid'])
            if not observer_cleanup['closed']:
                try:
                    os.kill(child['pid'], signal.SIGKILL)
                except ProcessLookupError:
                    pass
                observer_cleanup = shim_closed(child['pid'])
        checks = {'rejects': receipt['status'] != 0, 'childBoundaryReached': child is not None,
                  'boundedWithoutObserverKill': not receipt['observerTimeout'],
                  'exactStateGitAndCleanup': before == after, 'childClosed': closure['closed'],
                  'explicitReceipt': bool(receipt['stderr'].strip())}
        if mode == 'nonzero':
            checks['completeValidStdoutBeforeNonzero'] = child is not None and child.get('writtenBytes') == len(large) and child.get('exitStatus') == 7
        if mode == 'oversized':
            checks['actionableResourceReason'] = bool(re.search(r'limit|large|size|bytes|MiB|bounded', receipt['stderr'], re.I))
        if mode == 'timeout':
            checks['declaredDeadlineObserved'] = receipt['elapsedSeconds'] < 7 and not receipt['observerTimeout']
            checks['timeoutExplained'] = bool(re.search(r'time|deadline', receipt['stderr'], re.I))
        results.append({'id': name, 'checks': checks, 'pass': all(checks.values()), 'setup': setup,
                        'before': before, 'receipt': receipt, 'after': after, 'child': child, 'closure': closure,
                        'observerOrphanCleanup': observer_cleanup})
        own_lock = repo / '.git/promptdeck-rsi.lock'
        if receipt['observerTimeout'] and own_lock.exists():
            owner = own_lock.read_text()
            if owner == str(receipt['pid']) + '\n':
                own_lock.unlink()
                results[-1]['observerFixtureCleanup'] = 'Removed only the lock of the killed owned fixture process after recording failure.'

    setup = prepare_advance(repo)
    lock = repo / '.git/promptdeck-rsi.lock'
    lock.write_bytes(b'foreign-owned-marker\n')
    before = fingerprint(repo)
    receipt = invoke(repo, 'advance', 'remember', small)
    after = fingerprint(repo)
    checks = {'foreignLockRejected': receipt['status'] != 0 and 'locked' in receipt['stderr'].lower(),
              'foreignLockAndStateExact': before == after, 'boundedWithoutObserverKill': not receipt['observerTimeout']}
    results.append({'id': 'foreign-lock-remains-owned', 'checks': checks, 'pass': all(checks.values()),
                    'setup': setup, 'before': before, 'receipt': receipt, 'after': after})
    report = {'evidenceType': 'offline isolated Git and exact ledger with bounded child fault injection',
              'revision': revision, 'source': str(source), 'scriptSha256': digest(script),
              'gitVersion': git(repo, '--version').decode().strip(), 'largeBytes': len(large),
              'largeSha256': digest(large), 'overSupportBytes': len(oversized),
              'results': results, 'passed': sum(row['pass'] for row in results), 'total': len(results)}
except Exception as error:
    report = {'revision': revision, 'source': str(source), 'scriptSha256': digest(script),
              'incomplete': True, 'error': repr(error), 'results': results}
finally:
    shutil.rmtree(temporary)
    report['temporaryFilesRemoved'] = True
    report['scripts'] = {name: digest((here / name).read_bytes()) for name in ['run.py', 'git-child.py', 'scenarios.json']}
    Path(output).write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'output': output, 'passed': report.get('passed'), 'total': report.get('total'),
                  'incomplete': report.get('incomplete'), 'error': report.get('error')}))
