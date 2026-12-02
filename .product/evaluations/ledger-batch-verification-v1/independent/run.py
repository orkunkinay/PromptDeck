import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile

source, revision, node, output = sys.argv[1:5]
source = Path(source).resolve()
here = Path(__file__).resolve().parent
script_bytes = (source / 'scripts/product-rsi.mjs').read_bytes()
specifications = json.loads((here / 'scenarios.json').read_text())
if revision == specifications['baselineRevision']:
    if hashlib.sha256(script_bytes).hexdigest() != specifications['baselineScriptSha256']:
        raise RuntimeError('Approved baseline ledger script bytes changed')
real_git = shutil.which('git')
root = Path(tempfile.mkdtemp(prefix='pd050-independent-'))
results = []
report = None
identity_root = here.parents[3]


def git(repo, *arguments, env=None):
    result = subprocess.run(
        [real_git, *arguments], cwd=repo, env=env,
        stdin=subprocess.DEVNULL, capture_output=True, check=True
    )
    return result.stdout


identity = {}
for field, variable in [('user.name', 'NAME'), ('user.email', 'EMAIL')]:
    value = git(identity_root, 'config', field).decode().strip()
    identity['GIT_AUTHOR_' + variable] = value
    identity['GIT_COMMITTER_' + variable] = value
fixture_env = {**os.environ, **identity}


def empty_state():
    return {'version': 1, 'defaults': {'minutes': 45, 'iterations': 2},
            'sessions': [], 'completed': [], 'active': None}


def state_file(repo):
    return repo / '.product/rsi/state.json'


def write_state(repo, value):
    state_file(repo).write_text(json.dumps(value, indent=2) + '\n')


def checkpoint(reference, path, checksum, phase='remember'):
    return {'phase': phase, 'revision': reference, 'evidence': path, 'sha256': checksum}


def active_state(checkpoints):
    state = empty_state()
    state['active'] = {'id': 'isolated-evidence', 'checkpoints': checkpoints}
    return state


def fingerprint(repo):
    lock = repo / '.git/promptdeck-rsi.lock'
    return {
        'stateSha256': hashlib.sha256(state_file(repo).read_bytes()).hexdigest(),
        'head': git(repo, 'rev-parse', 'HEAD').decode().strip(),
        'indexAndWorktreeSha256': hashlib.sha256(git(repo, 'status', '--porcelain=v1', '-z')).hexdigest(),
        'ledgerLockPresent': lock.exists()
    }


def invoke(repo, *arguments, env=None):
    child = subprocess.Popen(
        [node, str(repo / 'scripts/product-rsi.mjs'), *arguments],
        cwd=repo, env=env or fixture_env, stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True
    )
    timed_out = False
    try:
        stdout, stderr = child.communicate(timeout=10)
    except subprocess.TimeoutExpired:
        timed_out = True
        os.killpg(child.pid, signal.SIGTERM)
        try:
            stdout, stderr = child.communicate(timeout=2)
        except subprocess.TimeoutExpired:
            os.killpg(child.pid, signal.SIGKILL)
            stdout, stderr = child.communicate(timeout=2)
    return {'arguments': list(arguments), 'status': child.returncode,
            'stdout': stdout.decode(errors='replace'),
            'stderr': stderr.decode(errors='replace'), 'observerTimeout': timed_out}


def check_case(repo, name, state, expected_pass, env=None):
    write_state(repo, state)
    before = fingerprint(repo)
    receipt = invoke(repo, 'check', env=env)
    after = fingerprint(repo)
    checks = {
        'expectedOutcome': receipt['status'] == 0 if expected_pass else receipt['status'] != 0,
        'noObserverTimeout': not receipt['observerTimeout'],
        'unchangedLedgerAndGit': before == after,
        'explicitReceipt': 'Ledger checks passed.' in receipt['stdout'] if expected_pass else bool(receipt['stderr'].strip())
    }
    results.append({'id': name, 'checks': checks, 'pass': all(checks.values()),
                    'state': state, 'before': before, 'receipt': receipt, 'after': after})


def initialize(repo, object_format=None):
    repo.mkdir()
    arguments = ['init', '-q']
    if object_format:
        arguments.append('--object-format=' + object_format)
    git(repo, *arguments)
    (repo / 'scripts').mkdir()
    (repo / 'scripts/product-rsi.mjs').write_bytes(script_bytes)
    (repo / '.product/rsi').mkdir(parents=True)
    (repo / '.product/evidence').mkdir()
    write_state(repo, empty_state())


try:
    repo = root / 'fixture'
    initialize(repo)
    unusual = '.product/evidence/name with space: tab\tΩ\nnext.bin'
    binary = b'prefix\x00\xff\x80\xc0\r\n' + b'f' * 64 + b' blob 999\n\x00payload-tail\n'
    fault_path = '.product/evidence/fault.bin'
    mutation_path = '.product/evidence/mutation.bin'
    (repo / unusual).write_bytes(binary)
    (repo / fault_path).write_bytes(b'fault-evidence\x00\r\nwithout-final-linefeed')
    (repo / mutation_path).write_bytes(b'mutation\x00committed\n')
    git(repo, 'add', '-f', '--', 'scripts', '.product', env=fixture_env)
    git(repo, 'commit', '-q', '-m', 'Synthetic historical evidence snapshot', env=fixture_env)
    historical = git(repo, 'rev-parse', 'HEAD').decode().strip()
    checksum = hashlib.sha256(binary).hexdigest()
    basic = checkpoint(historical, unusual, checksum)
    check_case(repo, 'binary-delimiters-and-unusual-path', active_state([basic]), True)
    check_case(repo, 'repeated-reference-both-digests-valid', active_state([
        basic, checkpoint(historical, unusual, checksum, 'observe')]), True)
    check_case(repo, 'repeated-reference-second-digest-wrong', active_state([
        basic, checkpoint(historical, unusual, hashlib.sha256(b'wrong repeated digest').hexdigest(), 'observe')]), False)

    (repo / unusual).write_bytes(b'new committed HEAD\x00\n')
    git(repo, 'add', '--', unusual, env=fixture_env)
    git(repo, 'commit', '-q', '-m', 'Synthetic newer evidence snapshot', env=fixture_env)
    worktree = b'changed working tree\x00\n'
    (repo / unusual).write_bytes(worktree)
    check_case(repo, 'historical-revision-not-head-or-worktree', active_state([basic]), True)
    check_case(repo, 'worktree-digest-cannot-substitute', active_state([
        checkpoint(historical, unusual, hashlib.sha256(worktree).hexdigest())]), False)

    fake = root / 'fake-bin'
    fake.mkdir()
    shutil.copyfile(here / 'git-child.py', fake / 'git')
    (fake / 'git').chmod(0o700)
    fault = checkpoint(historical, fault_path, hashlib.sha256((repo / fault_path).read_bytes()).hexdigest())
    for mode, case in [('nonzero', 'git-child-nonzero-after-valid-bytes'),
                       ('truncate', 'git-child-truncated-output'),
                       ('trailing', 'git-child-unrequested-trailing-output')]:
        trace = root / (mode + '.jsonl')
        env = {**fixture_env, 'PATH': str(fake) + os.pathsep + os.environ['PATH'],
               'PD050_REAL_GIT': real_git, 'PD050_VALID_SPEC': historical + ':' + fault_path,
               'PD050_CHILD_MODE': mode, 'PD050_TRACE': str(trace)}
        check_case(repo, case, active_state([fault]), False, env)
        results[-1]['childTrace'] = [json.loads(line) for line in trace.read_text().splitlines()] if trace.exists() else []
        results[-1]['checks']['childBoundaryReached'] = bool(results[-1]['childTrace'])
        results[-1]['pass'] = all(results[-1]['checks'].values())

    write_state(repo, empty_state())
    mutation_receipts = [invoke(repo, 'open', '5', '1'), invoke(repo, 'start', 'isolated-mutation')]
    mutation_receipts.append(invoke(repo, 'advance', 'remember', mutation_path))
    changed = json.loads(state_file(repo).read_text())
    recorded = (changed.get('active') or {}).get('checkpoints', [])
    accepted_checkpoint = recorded[0] if recorded else {}
    checks = {'ordinaryMutationPasses': all(item['status'] == 0 for item in mutation_receipts),
              'expectedPhaseRecorded': accepted_checkpoint.get('phase') == 'remember',
              'commitAndChecksumRecorded': accepted_checkpoint.get('revision') == git(repo, 'rev-parse', 'HEAD').decode().strip() and accepted_checkpoint.get('sha256') == hashlib.sha256((repo / mutation_path).read_bytes()).hexdigest(),
              'lockReleased': not fingerprint(repo)['ledgerLockPresent']}
    results.append({'id': 'mutation-time-committed-evidence-still-advances', 'checks': checks,
                    'pass': all(checks.values()), 'receipts': mutation_receipts, 'state': changed})

    write_state(repo, empty_state())
    open_receipt = invoke(repo, 'open', '5', '1')
    start_receipt = invoke(repo, 'start', 'isolated-mutation')
    (repo / mutation_path).write_bytes(b'uncommitted mutation evidence\x00')
    before = fingerprint(repo)
    rejected = invoke(repo, 'advance', 'remember', mutation_path)
    after = fingerprint(repo)
    checks = {'setupPasses': open_receipt['status'] == start_receipt['status'] == 0,
              'uncommittedEvidenceRejected': rejected['status'] != 0 and 'Commit the current evidence' in rejected['stderr'],
              'unchangedLedgerAndGit': before == after, 'lockReleased': not after['ledgerLockPresent']}
    results.append({'id': 'mutation-time-dirty-evidence-rejects-without-state-change',
                    'checks': checks, 'pass': all(checks.values()), 'receipt': rejected,
                    'before': before, 'after': after})

    sha_repo = root / 'sha256-fixture'
    try:
        initialize(sha_repo, 'sha256')
        sha_path = '.product/evidence/sha256.bin'
        payload = b'Git SHA256 history\x00\n'
        (sha_repo / sha_path).write_bytes(payload)
        git(sha_repo, 'add', '-f', '--', 'scripts', '.product', env=fixture_env)
        git(sha_repo, 'commit', '-q', '-m', 'Synthetic SHA256 evidence snapshot', env=fixture_env)
        sha_revision = git(sha_repo, 'rev-parse', 'HEAD').decode().strip()
        check_case(sha_repo, 'sha256-git-history-if-supported', active_state([
            checkpoint(sha_revision, sha_path, hashlib.sha256(payload).hexdigest())]), True)
    except subprocess.CalledProcessError as error:
        results.append({'id': 'sha256-git-history-if-supported', 'unsupportedFixture': True,
                        'error': error.stderr.decode(errors='replace')})
    supported = [item for item in results if 'pass' in item]
    report = {'evidenceType': 'isolated Git histories and exact ledger script with injected child failures',
              'source': str(source), 'revision': revision, 'scriptSha256': hashlib.sha256(script_bytes).hexdigest(),
              'gitVersion': git(repo, '--version').decode().strip(), 'results': results,
              'passed': sum(item['pass'] for item in supported), 'total': len(supported)}
except Exception as error:
    report = {'evidenceType': 'isolated Git histories and exact ledger script with injected child failures',
              'source': str(source), 'revision': revision, 'incomplete': True,
              'error': repr(error), 'results': results}
finally:
    shutil.rmtree(root)
    report['temporaryFilesRemoved'] = True
    report['scripts'] = {name: hashlib.sha256((here / name).read_bytes()).hexdigest()
                         for name in ['run.py', 'git-child.py', 'scenarios.json']}
    Path(output).write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'output': output, 'passed': report.get('passed'), 'total': report.get('total'),
                  'incomplete': report.get('incomplete'), 'error': report.get('error')}))
