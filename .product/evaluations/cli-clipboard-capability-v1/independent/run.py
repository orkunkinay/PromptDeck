import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

source, revision, node, output = sys.argv[1:5]
if sys.platform != 'darwin':
    raise RuntimeError('This independent actual-host suite is explicitly Darwin-only')
if not Path(node).is_absolute():
    raise RuntimeError('Node executable must be supplied as an absolute path')
binary = Path(source).resolve() / 'bin' / 'promptdeck.mjs'
here = Path(__file__).resolve().parent
scenario_bytes = (here / 'scenarios.json').read_bytes()
scenarios = json.loads(scenario_bytes)
root = Path(tempfile.mkdtemp(prefix='pd-independent-clipboard-path-'))
results = []
body = 'INDEPENDENT-COPY\r\nCafé 😀\r\n\r\n'


def recorder(path, label, code=0):
    path.parent.mkdir(parents=True, exist_ok=True)
    entrypoint = path.with_name(path.name + '.owned-entry.cjs')
    script = "const fs=require('node:fs');const bytes=fs.readFileSync(0);fs.appendFileSync(process.env.PD_OWNED_COPY_LOG,JSON.stringify({label:" + json.dumps(label) + ",bytes:bytes.toString('base64'),arguments:process.argv.slice(3),interpreterArguments:process.argv.slice(2)})+'\\n');process.exitCode=" + str(code) + ';\n'
    entrypoint.write_text(script)
    entrypoint.chmod(0o600)
    path.write_text('#!' + node + ' ' + str(entrypoint) + '\n')
    path.chmod(0o700)


def cli(env, *args):
    r = subprocess.run([node, str(binary), *args], env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=15)
    receipt = {'args': list(args), 'status': r.returncode, 'stdout': r.stdout, 'stderr': r.stderr}
    if r.returncode == 0 and '--json' in args:
        receipt['json'] = json.loads(r.stdout)
    return receipt


def events(log):
    return [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []


def state(path):
    return {'bytes': path.read_text(), 'mtimeNs': str(path.stat().st_mtime_ns), 'value': json.loads(path.read_text())}

try:
    for scenario in scenarios:
        folder = root / scenario['id']
        folder.mkdir(mode=0o700)
        scratch = folder / 'scratch'
        scratch.mkdir(mode=0o700)
        library = folder / 'library.json'
        log = folder / 'owned-recorder.jsonl'
        first = folder / 'first'
        later = folder / 'later'
        first.mkdir()
        later.mkdir()
        if scenario['id'] == 'nonexecutable-earlier-later-recorder':
            recorder(first / 'pbcopy', 'must-never-run')
            (first / 'pbcopy').chmod(0o600)
            recorder(later / 'pbcopy', 'later')
            search_path = str(first) + os.pathsep + str(later)
        elif scenario['id'] == 'directory-earlier-later-symlink':
            (first / 'pbcopy').mkdir()
            target = folder / 'owned-target.cjs'
            recorder(target, 'symlink-target')
            (later / 'pbcopy').symlink_to(target)
            search_path = str(first) + os.pathsep + str(later)
        elif scenario['id'] == 'first-executable-fails-no-fallback':
            recorder(first / 'pbcopy', 'first-failure', 7)
            recorder(later / 'pbcopy', 'forbidden-fallback')
            search_path = str(first) + os.pathsep + str(later)
        else:
            route = folder / 'route'
            physical = folder / 'physical'
            (physical / 'deep').mkdir(parents=True)
            route.mkdir()
            (route / 'link').symlink_to(physical / 'deep', target_is_directory=True)
            if scenario.get('noTool'):
                (physical / 'bin').mkdir()
                recorder(route / 'bin' / 'pbcopy', 'lexical-decoy')
            else:
                recorder(physical / 'bin' / 'pbcopy', 'physical-recorder')
            search_path = str(route / 'link') + '/../bin'
        env = {**os.environ, 'PATH': search_path, 'TMPDIR': str(scratch), 'PROMPTDECK_LIBRARY': str(library), 'PD_OWNED_COPY_LOG': str(log), 'EDITOR': '', 'VISUAL': ''}
        preflight = None
        if scenario['id'] == 'symlink-dotdot-physical-path':
            direct = subprocess.run([search_path + '/pbcopy'], env=env, input=body.encode(), capture_output=True, timeout=10)
            preflight = {'status': direct.returncode, 'stdout': direct.stdout.decode(), 'stderr': direct.stderr.decode(), 'events': events(log)}
            if direct.returncode != 0 or len(preflight['events']) != 1 or preflight['events'][0]['label'] != 'physical-recorder':
                raise RuntimeError('Physical-path owned recorder preflight failed')
            log.unlink()
        setup = cli(env, 'add', '/independent-copy', '--title', 'Private copy holdout', '--content', body)
        if setup['status'] != 0:
            raise RuntimeError('CLI fixture setup failed')
        before = state(library)
        before_events = events(log)
        doctor = cli(env, 'doctor', '--json')
        after_doctor = state(library)
        doctor_events = events(log)
        copy = cli(env, 'copy', '/independent-copy')
        after_copy = state(library)
        copied_events = events(log)
        old_prompt = next(p for p in before['value']['prompts'] if p['command'] == '/independent-copy')
        new_prompt = next(p for p in after_copy['value']['prompts'] if p['command'] == '/independent-copy')
        checks = {
            'doctorExpectedAvailability': doctor['status'] == 0 and doctor.get('json', {}).get('clipboardAvailable') is (not scenario.get('noTool', False)),
            'doctorObservational': before == after_doctor,
            'doctorNeverInvokesTool': before_events == doctor_events == [],
            'expectedToolCalls': len(copied_events) == 0 if scenario.get('noTool') else len(copied_events) == 1 and copied_events[0]['label'] == scenario['expected'],
            'settingsExact': before['value']['settings'] == after_copy['value']['settings'],
            'otherRecordsExact': [p for p in before['value']['prompts'] if p['command'] != '/independent-copy'] == [p for p in after_copy['value']['prompts'] if p['command'] != '/independent-copy']
        }
        if not scenario.get('noTool'):
            checks['exactBytes'] = len(copied_events) == 1 and base64.b64decode(copied_events[0]['bytes']) == body.encode()
        if scenario['success']:
            checks['copySuccess'] = copy['status'] == 0
            checks['oneUsage'] = new_prompt['usageCount'] == old_prompt['usageCount'] + 1
        else:
            checks['copyFailure'] = copy['status'] != 0 and ('print' in copy['stderr'] if scenario.get('noTool') else '7' in copy['stderr'])
            checks['usageAndLibraryExact'] = before['bytes'] == after_copy['bytes'] and before['mtimeNs'] == after_copy['mtimeNs']
        record = {'id': scenario['id'], 'ownedPATH': search_path, 'recorderPreflight': preflight, 'setup': setup, 'before': before, 'doctor': doctor, 'afterDoctor': after_doctor, 'doctorEvents': doctor_events, 'copy': copy, 'afterCopy': after_copy, 'recorderEvents': copied_events, 'checks': checks, 'pass': all(checks.values())}
        results.append(record)
        Path(output).write_text(json.dumps({'revision': revision, 'incomplete': True, 'results': results}, indent=2) + '\n')
    report = {'evidenceType': 'independent synthetic actual Darwin CLI with owned pbcopy recorders only; OS clipboard unreachable by PATH', 'revision': revision, 'source': str(Path(source).resolve()), 'binarySha256': hashlib.sha256(binary.read_bytes()).hexdigest(), 'runnerSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), 'scenarioSha256': hashlib.sha256(scenario_bytes).hexdigest(), 'node': node, 'platform': sys.platform, 'passed': sum(r['pass'] for r in results), 'total': len(results), 'results': results}
    Path(output).write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'passed': report['passed'], 'total': report['total'], 'results': [{'id': r['id'], 'checks': r['checks']} for r in results]}))
finally:
    shutil.rmtree(root)
