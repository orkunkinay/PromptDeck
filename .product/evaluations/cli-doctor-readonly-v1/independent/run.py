import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

source, revision, node, output = sys.argv[1:5]
binary = Path(source).resolve() / 'bin' / 'promptdeck.mjs'
here = Path(__file__).resolve().parent
scenario_bytes = (here / 'scenarios.json').read_bytes()
scenarios = json.loads(scenario_bytes)
root = Path(tempfile.mkdtemp(prefix='pd-independent-doctor-'))
empty_path = root / 'empty-path'
empty_path.mkdir(mode=0o700)
results = []
expected_keys = sorted(['libraryPath', 'libraryExists', 'promptCount', 'versionCount', 'variantCount', 'schemaVersion', 'settingsTrigger', 'clipboardAvailable'])

def child(env, *args):
    r = subprocess.run([node, str(binary), *args], env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=15)
    record = {'args': list(args), 'status': r.returncode, 'stdout': r.stdout, 'stderr': r.stderr}
    if r.returncode == 0 and '--json' in args:
        record['json'] = json.loads(r.stdout)
    return record

def entries(directory):
    return sorted(str(path.relative_to(directory)) + ('/' if path.is_dir() else '') for path in directory.rglob('*'))

def file_state(path):
    return {'exists': True, 'bytes': path.read_text(), 'mtimeNs': str(path.stat().st_mtime_ns)} if path.exists() else {'exists': False}

def seed_shape(report, path, exists):
    return sorted(report) == expected_keys and report['libraryPath'] == str(path) and report['libraryExists'] is exists and report['promptCount'] == 5 and report['versionCount'] == 5 and report['variantCount'] == 5 and report['schemaVersion'] == 1 and report['settingsTrigger'] == ';;' and isinstance(report['clipboardAvailable'], bool)

try:
    for scenario in scenarios:
        folder = root / scenario['id']
        folder.mkdir(mode=0o700)
        scratch = folder / 'scratch'
        scratch.mkdir(mode=0o700)
        configured = folder / 'configured-home'
        env = {**os.environ, 'PATH': str(empty_path), 'TMPDIR': str(scratch), 'EDITOR': '', 'VISUAL': '', 'PROMPTDECK_HOME': str(configured), 'XDG_DATA_HOME': str(folder / 'unused-xdg')}
        healthy = folder / 'environment-owner' / 'library.json'
        env['PROMPTDECK_LIBRARY'] = str(healthy)
        setup = [child(env, 'add', '/independent-diagnosis', '--content', 'FIRST-SAVED-BODY\n'), child(env, 'edit', '/independent-diagnosis', '--content', 'SECOND-SAVED-BODY\n')]
        if any(r['status'] != 0 for r in setup):
            raise RuntimeError('Controlled healthy fixture did not initialize')
        healthy_before = file_state(healthy)
        actual = json.loads(healthy_before['bytes'])
        healthy_report = child(env, 'doctor', '--json')
        healthy_after = file_state(healthy)
        healthy_json = healthy_report.get('json', {})
        checks = {
            'healthyControlExact': healthy_before == healthy_after,
            'healthyCountsAndShape': healthy_report['status'] == 0 and sorted(healthy_json) == expected_keys and healthy_json['libraryPath'] == str(healthy) and healthy_json['libraryExists'] is True and healthy_json['promptCount'] == len(actual['prompts']) and healthy_json['versionCount'] == sum(len(p['versions']) for p in actual['prompts']) and healthy_json['variantCount'] == sum(len(p['variants']) for p in actual['prompts']) and healthy_json['schemaVersion'] == actual['schemaVersion'] and healthy_json['settingsTrigger'] == actual['settings']['trigger']
        }
        record = {'id': scenario['id'], 'setup': setup, 'healthyBefore': healthy_before, 'healthyReport': healthy_report, 'healthyAfter': healthy_after, 'checks': checks}
        if scenario['id'] == 'corrupt-explicit-over-healthy-env':
            selected = folder / 'selected-corrupt.json'
            selected.write_bytes(b'{ invalid authored JSON\n')
            before = file_state(selected)
            before_entries = entries(folder)
            receipts = [child(env, 'doctor', '--library', str(selected)), child(env, 'doctor', '--json', '--library', str(selected))]
            after = file_state(selected)
            checks.update({'corruptNonzero': all(r['status'] != 0 for r in receipts), 'effectivePathError': all(str(selected) in r['stderr'] and not r['stdout'] for r in receipts), 'corruptBytesExact': before == after, 'noArtifacts': before_entries == entries(folder), 'conflictingEnvExact': healthy_before == file_state(healthy)})
            record.update({'selected': str(selected), 'before': before, 'receipts': receipts, 'after': after, 'entriesBefore': before_entries, 'entriesAfter': entries(folder)})
        else:
            configured_mode = scenario['id'] == 'configured-home-and-deliberate-first-use'
            if configured_mode:
                env.pop('PROMPTDECK_LIBRARY')
                selected = configured / 'library.json'
                flags = []
            else:
                selected = folder / 'selected' / 'missing' / 'library.json'
                flags = ['--library', str(selected)]
            before_entries = entries(folder)
            first = child(env, 'doctor', '--json', *flags)
            repeated = child(env, 'doctor', '--json', *flags)
            text = child(env, 'doctor', *flags)
            after_diagnosis = file_state(selected)
            checks.update({'allDiagnosticStatuses': all(r['status'] == 0 for r in [first, repeated, text]), 'exactMissingReports': seed_shape(first.get('json', {}), selected, False) and seed_shape(repeated.get('json', {}), selected, False), 'textMissingAndPath': str(selected) in text['stdout'] and 'Library exists: no' in text['stdout'], 'noInitialization': not after_diagnosis['exists'] and not selected.parent.exists(), 'noDiagnosticArtifacts': before_entries == entries(folder), 'conflictingEnvExact': healthy_before == file_state(healthy)})
            record.update({'selected': str(selected), 'entriesBefore': before_entries, 'first': first, 'repeated': repeated, 'text': text, 'afterDiagnosis': after_diagnosis, 'entriesAfterDiagnosis': entries(folder)})
            if configured_mode:
                initialized = child(env, 'list', '--json')
                seeded = file_state(selected)
                data = json.loads(seeded['bytes']) if seeded['exists'] else None
                checks['deliberateFirstUse'] = not after_diagnosis['exists'] and initialized['status'] == 0 and isinstance(initialized.get('json'), list) and len(initialized['json']) == 5 and data is not None and len(data['prompts']) == 5
                before_existing = file_state(selected)
                existing_report = child(env, 'doctor', '--json')
                after_existing = file_state(selected)
                checks['newExistingDiagnosisExact'] = before_existing == after_existing and seed_shape(existing_report.get('json', {}), selected, True)
                record['deliberateInitialization'] = {'receipt': initialized, 'file': seeded, 'existingDoctor': existing_report, 'beforeExisting': before_existing, 'afterExisting': after_existing}
        record['pass'] = all(checks.values())
        results.append(record)
        Path(output).write_text(json.dumps({'revision': revision, 'incomplete': True, 'results': results}, indent=2) + '\n')
    report = {'evidenceType': 'independent synthetic actual packaged doctor with explicit path precedence', 'revision': revision, 'source': str(Path(source).resolve()), 'binarySha256': hashlib.sha256(binary.read_bytes()).hexdigest(), 'runnerSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), 'scenarioSha256': hashlib.sha256(scenario_bytes).hexdigest(), 'environment': {'absoluteNode': node, 'PATH': 'fresh owned empty directory', 'configuredPaths': 'all explicit owned synthetic paths', 'clipboardCommands': 'not invoked'}, 'passed': sum(r['pass'] for r in results), 'total': len(results), 'results': results}
    Path(output).write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'passed': report['passed'], 'total': report['total'], 'results': [{'id': r['id'], 'checks': r['checks']} for r in results]}))
finally:
    shutil.rmtree(root)
