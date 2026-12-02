import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

source, revision, node, output = sys.argv[1:5]
source = Path(source).resolve()
here = Path(__file__).resolve().parent
real_git = shutil.which('git')
root = Path(tempfile.mkdtemp(prefix='pd050-split-'))
report = None
script = (source / 'scripts/product-rsi.mjs').read_bytes()


def git(repo, *arguments, env=None):
    return subprocess.run([real_git, *arguments], cwd=repo, env=env,
                          stdin=subprocess.DEVNULL, capture_output=True, check=True).stdout


def fingerprint(repo, state):
    return {'state': hashlib.sha256(state.read_bytes()).hexdigest(),
            'head': git(repo, 'rev-parse', 'HEAD').decode().strip(),
            'status': hashlib.sha256(git(repo, 'status', '--porcelain=v1', '-z')).hexdigest()}


try:
    repo = root / 'repo'
    repo.mkdir()
    git(repo, 'init', '-q')
    (repo / 'scripts').mkdir()
    (repo / 'scripts/product-rsi.mjs').write_bytes(script)
    (repo / '.product/rsi').mkdir(parents=True)
    (repo / '.product/evidence').mkdir()
    state_path = repo / '.product/rsi/state.json'
    state_path.write_text('{}\n')
    payloads = []
    for index in range(4):
        data = (bytes([index, 0, 255, 128, 192, 10, 13]) * 50000)[:320 * 1024]
        path = f'.product/evidence/group-{index}.bin'
        (repo / path).write_bytes(data)
        payloads.append({'path': path, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
    env = dict(os.environ)
    for field, suffix in [('user.name', 'NAME'), ('user.email', 'EMAIL')]:
        value = git(here.parents[3], 'config', field).decode().strip()
        env['GIT_AUTHOR_' + suffix] = value
        env['GIT_COMMITTER_' + suffix] = value
    git(repo, 'add', '-f', '--', 'scripts', '.product', env=env)
    git(repo, 'commit', '-q', '-m', 'Synthetic bounded evidence group', env=env)
    reference = git(repo, 'rev-parse', 'HEAD').decode().strip()
    shim = root / 'bin'
    shim.mkdir()
    shutil.copyfile(here / 'split-git.py', shim / 'git')
    (shim / 'git').chmod(0o700)
    results = []
    for mode in ['healthy', 'wrong-last-digest']:
        phases = ['remember', 'observe', 'hypothesise', 'prioritise']
        checkpoints = [{'phase': phases[index], 'revision': reference,
                        'evidence': entry['path'], 'sha256': entry['sha256']}
                       for index, entry in enumerate(payloads)]
        if mode == 'wrong-last-digest':
            checkpoints[-1]['sha256'] = '0' * 64
        state_path.write_text(json.dumps({'version': 1, 'defaults': {'minutes': 45, 'iterations': 2},
                                         'sessions': [], 'completed': [],
                                         'active': {'id': 'bounded-group', 'checkpoints': checkpoints}}, indent=2) + '\n')
        trace_path = root / (mode + '.jsonl')
        before = fingerprint(repo, state_path)
        run = subprocess.run([node, str(repo / 'scripts/product-rsi.mjs'), 'check'], cwd=repo,
                             env={**env, 'PATH': str(shim) + os.pathsep + env['PATH'],
                                  'PD050_REAL_GIT': real_git, 'PD050_TRACE': str(trace_path)},
                             stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=10)
        after = fingerprint(repo, state_path)
        trace = [json.loads(line) for line in trace_path.read_text().splitlines()]
        checks = {'expectedOutcome': run.returncode == 0 if mode == 'healthy' else run.returncode != 0,
                  'unchangedLedgerAndGit': before == after,
                  'clearReceipt': 'Ledger checks passed.' in run.stdout if mode == 'healthy' else 'checksum mismatch' in run.stderr,
                  'individualBlobsUnderOriginalLimit': all(entry['bytes'] < 1024 * 1024 for entry in payloads),
                  'constructedGroupExceedsLimit': sum(entry['bytes'] for entry in payloads) > 1024 * 1024}
        batches = [entry for entry in trace if '--batch' in entry['args']]
        if batches:
            checks['realOversizedGroupThenBoundedSplit'] = (
                any(entry['requestCount'] == 4 and entry['stdoutBytes'] > 1024 * 1024 for entry in batches)
                and sum(entry['requestCount'] == 2 and entry['stdoutBytes'] < 1024 * 1024 for entry in batches) >= 2
            )
        results.append({'id': mode, 'checks': checks, 'pass': all(checks.values()),
                        'before': before, 'status': run.returncode, 'stdout': run.stdout,
                        'stderr': run.stderr, 'after': after, 'gitCalls': trace})
    flags = [passed for case in results for passed in case['checks'].values()]
    report = {'evidenceType': 'separate isolated real Git output-buffer split correctness supplement',
              'source': str(source), 'revision': revision,
              'scriptSha256': hashlib.sha256(script).hexdigest(),
              'payloads': payloads, 'results': results,
              'passed': sum(case['pass'] for case in results), 'total': len(results),
              'assertionsPassed': sum(flags), 'assertionsTotal': len(flags),
              'measurementLimit': 'No timings or memory claim. The Git shim captures at most this bounded synthetic group to record true bytes; it changes no child output or status.'}
finally:
    shutil.rmtree(root)
    if report is not None:
        report['temporaryFilesRemoved'] = True
        report['scripts'] = {name: hashlib.sha256((here / name).read_bytes()).hexdigest()
                             for name in ['split-group.py', 'split-git.py', 'split-criteria.md']}
        Path(output).write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'output': output, 'passed': report['passed'], 'total': report['total'],
                  'assertionsPassed': report['assertionsPassed'], 'assertionsTotal': report['assertionsTotal']}))
