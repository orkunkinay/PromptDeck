import copy
import hashlib
import json
from pathlib import Path
import re
import sys

raw_file, prior_audit_file, output_file = map(Path, sys.argv[1:4])
raw_bytes = raw_file.read_bytes()
raw = json.loads(raw_bytes)
audit = json.loads(prior_audit_file.read_bytes())
if audit['inputSha256'] != hashlib.sha256(raw_bytes).hexdigest():
    raise RuntimeError('Prior strengthened audit is for different raw bytes')
if audit['revision'] != raw['revision']:
    raise RuntimeError('Audit revision mismatch')
results = copy.deepcopy(audit['results'])
original_predicate = None
for result in results:
    if result['id'] != 'stalled-prefix-child-advance':
        continue
    original_predicate = result['checks']['timeoutExplained']
    receipt = next(row['receipt'] for row in raw['results'] if row['id'] == result['id'])
    result['checks']['timeoutExplained'] = bool(re.search(
        r'timeout|timed?\s+out|deadline|exceed(?:ed|s)?[^\n]*\b(?:seconds?|milliseconds?)\b',
        receipt['stderr'], re.I))
    result['pass'] = all(result['checks'].values())
    result['durationReceipt'] = {
        'elapsedSeconds': receipt['elapsedSeconds'],
        'observerTimeout': receipt['observerTimeout'],
        'stderr': receipt['stderr']
    }
report = {
    'evidenceType': 'paired static audit of explicit timeout duration wording',
    'revision': raw['revision'],
    'rawSha256': hashlib.sha256(raw_bytes).hexdigest(),
    'priorAuditSha256': hashlib.sha256(prior_audit_file.read_bytes()).hexdigest(),
    'auditSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
    'originalRawPassed': raw.get('passed'), 'originalRawTotal': raw.get('total'),
    'originalLexicalTimeoutPredicate': original_predicate,
    'results': results, 'passed': sum(row['pass'] for row in results), 'total': len(results)
}
output_file.write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps({'passed': report['passed'], 'total': report['total']}))
