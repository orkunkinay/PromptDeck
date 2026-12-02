import hashlib
import json
import os
from pathlib import Path
import shlex
import shutil
import subprocess
import sys
import tempfile

source, revision, node, output = sys.argv[1:5]
source = Path(source).resolve()
binary = source / 'bin' / 'promptdeck.mjs'
here = Path(__file__).resolve().parent
editor = here / 'editor.cjs'
scenario_bytes = (here / 'scenarios.json').read_bytes()
scenarios = json.loads(scenario_bytes)
root = Path(tempfile.mkdtemp(prefix='pd-independent-add-'))
results = []

def read_library(path):
    text = path.read_text()
    return {'bytes': text, 'value': json.loads(text)}

def cli(env, *args):
    r = subprocess.run([node, str(binary), *args], env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=15)
    return {'args': list(args), 'status': r.returncode, 'stdout': r.stdout, 'stderr': r.stderr}

try:
    for scenario in scenarios:
        folder = root / scenario['id']
        folder.mkdir(mode=0o700)
        scratch = folder / 'scratch'
        scratch.mkdir(mode=0o700)
        library = folder / 'library.json'
        env = {**os.environ, 'PROMPTDECK_LIBRARY': str(library), 'TMPDIR': str(scratch), 'EDITOR': shlex.quote(node) + ' ' + shlex.quote(str(editor)), 'VISUAL': '', 'PD_ADD_CONTROL': str(folder), 'PD_ADD_MODE': scenario['mode']}
        setup = cli(env, 'add', '/independent-owner', '--title', 'Existing alias owner', '--content', 'SAVED-OWNER-BODY\n', '--alias', '/independent-held-alias')
        if setup['status'] != 0:
            raise RuntimeError('Synthetic owner setup failed')
        before = read_library(library)
        receipt = cli(env, 'add', '/independent-added', '--edit')
        opened = [json.loads(line) for line in (folder / 'invocations.jsonl').read_text().splitlines()]
        after = read_library(library)
        expected_document = opened[0]['edited']
        original_path = Path(opened[0]['filename'])
        candidates = [original_path]
        for token in shlex.split(receipt['stderr'].replace('\n', ' ')):
            candidate = token.rstrip('.,;:')
            if candidate.startswith(str(scratch)):
                candidates.append(Path(candidate))
        recovery = []
        for candidate in dict.fromkeys(candidates):
            if not candidate.is_file() or candidate.read_bytes() != expected_document.encode():
                continue
            recovery.append({'path': str(candidate), 'exactBytes': True, 'advertised': str(candidate) in receipt['stderr'], 'fileMode': candidate.stat().st_mode & 0o777, 'directoryMode': candidate.parent.stat().st_mode & 0o777, 'privateDirectory': candidate.parent.stat().st_mode & 0o077 == 0})
        checks = {'oneEditor': len(opened) == 1, 'noDocumentInFeedback': 'PRIVATE-INDEPENDENT-DRAFT' not in receipt['stderr'] and 'PRIVATE-INDEPENDENT-DRAFT' not in receipt['stdout']}
        if scenario['mode'] == 'normal':
            added = next((p for p in after['value']['prompts'] if p['command'] == '/independent-added'), None)
            checks.update({'success': receipt['status'] == 0, 'exactOneV1': added is not None and len(added['versions']) == 1 and added['versions'][0]['content'] == opened[0]['body'], 'cleanedUp': not original_path.exists() and not original_path.parent.exists() and not recovery})
        else:
            checks.update({'nonzeroReject': receipt['status'] != 0, 'libraryBytesExact': before['bytes'] == after['bytes'], 'oneExactPrivateRecovery': len(recovery) == 1 and recovery[0]['advertised'] and recovery[0]['privateDirectory']})
        record = {'id': scenario['id'], 'setup': setup, 'before': before, 'receipt': receipt, 'editorInvocations': opened, 'after': after, 'recovery': recovery, 'checks': checks}
        if scenario.get('recovery'):
            if recovery:
                recover_folder = folder / 'deliberate-recovery'
                recover_folder.mkdir(mode=0o700)
                recover_env = {**env, 'PD_ADD_CONTROL': str(recover_folder), 'PD_ADD_MODE': 'recover', 'PD_ADD_RETAINED': recovery[0]['path']}
                recover_receipt = cli(recover_env, 'add', '/independent-recovered', '--edit')
                recover_openings = [json.loads(line) for line in (recover_folder / 'invocations.jsonl').read_text().splitlines()]
                recovered_library = read_library(library)
                restored = next((p for p in recovered_library['value']['prompts'] if p['command'] == '/independent-recovered'), None)
                checks['deliberateRecoveryWorks'] = recover_receipt['status'] == 0 and len(recover_openings) == 1 and restored is not None and restored['body'] == opened[0]['body'] and len(restored['versions']) == 1
                owner_before = next(p for p in before['value']['prompts'] if p['command'] == '/independent-owner')
                owner_after = next(p for p in recovered_library['value']['prompts'] if p['command'] == '/independent-owner')
                checks['originalOwnerExactAfterRecovery'] = owner_before == owner_after
                checks['recoveryFeedbackPrivate'] = 'PRIVATE-INDEPENDENT-DRAFT' not in recover_receipt['stdout'] and 'PRIVATE-INDEPENDENT-DRAFT' not in recover_receipt['stderr']
                record['deliberateRecovery'] = {'receipt': recover_receipt, 'editorInvocations': recover_openings, 'after': recovered_library}
            else:
                checks.update({'deliberateRecoveryWorks': False, 'originalOwnerExactAfterRecovery': False, 'recoveryFeedbackPrivate': False})
        record['pass'] = all(checks.values())
        results.append(record)
        Path(output).write_text(json.dumps({'revision': revision, 'incomplete': True, 'results': results}, indent=2) + '\n')
    report = {'evidenceType': 'synthetic independent packaged CLI and controlled non-GUI Add editor', 'revision': revision, 'source': str(source), 'binarySha256': hashlib.sha256(binary.read_bytes()).hexdigest(), 'runnerSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(), 'editorSha256': hashlib.sha256(editor.read_bytes()).hexdigest(), 'scenarioSha256': hashlib.sha256(scenario_bytes).hexdigest(), 'passed': sum(record['pass'] for record in results), 'total': len(results), 'results': results}
    Path(output).write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'passed': report['passed'], 'total': report['total'], 'results': [{'id': record['id'], 'checks': record['checks']} for record in results]}))
finally:
    shutil.rmtree(root)
