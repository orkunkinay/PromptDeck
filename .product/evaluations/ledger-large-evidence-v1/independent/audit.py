import hashlib
import json
from pathlib import Path
import re
import sys

input_file, output_file = map(Path, sys.argv[1:3])
payload = input_file.read_bytes()
raw = json.loads(payload)
results = []
for row in raw['results']:
    checks = dict(row['checks'])
    diagnostics = []
    stderr = row['receipt']['stderr']
    if row['id'] == 'repeated-large-wrong-second-digest':
        checks['secondDigestBoundaryReached'] = bool(re.search(
            r'Evidence checksum mismatch in isolated-large-evidence/observe\.', stderr))
        if not checks['secondDigestBoundaryReached']:
            diagnostics.append('A generic earlier recovery failure cannot demonstrate rejection of the second digest.')
    if row['id'] in ['over-support-advance', 'over-support-historical-check', 'bounded-over-cap-child-advance']:
        checks['semanticResourceReason'] = bool(re.search(
            r'exceed|limit|too\s+large|maximum|bounded|MiB|[0-9]+\s*bytes', stderr, re.I))
        if not checks['semanticResourceReason']:
            diagnostics.append('The evidence filename containing large is not a resource-limit explanation.')
    if row['id'] == 'nonzero-after-valid-large-stdout-advance' and not checks.get('completeValidStdoutBeforeNonzero'):
        diagnostics.append('The shim started, but its complete-output/nonzero boundary was not reached; this is unsupported boundary coverage.')
    results.append({'id': row['id'], 'checks': checks, 'pass': all(checks.values()), 'diagnostics': diagnostics})
report = {
    'evidenceType': 'independent strengthened raw integrity audit frozen before candidate',
    'revision': raw['revision'], 'inputSha256': hashlib.sha256(payload).hexdigest(),
    'auditSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
    'originalPassed': raw.get('passed'), 'originalTotal': raw.get('total'),
    'results': results, 'passed': sum(row['pass'] for row in results), 'total': len(results)
}
output_file.write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'passed': report['passed'], 'total': report['total']}))
