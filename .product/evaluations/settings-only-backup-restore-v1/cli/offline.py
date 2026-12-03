"""Pure source and immutable input checks; no application execution."""
import ast
import copy
import json
import hashlib
from pathlib import Path
import runpy

here = Path(__file__).resolve().parent
source = (here / 'observe.py').read_text()
ast.parse(source)
module = runpy.run_path(str(here / 'observe.py'), run_name='offline_source_only')
inputs = module['inputs']()
assert len(inputs['empty']) == 432
assert hashlib.sha256(inputs['empty']).hexdigest() == module['EMPTY_SHA']
assert len(inputs['populated']) == 12324
assert hashlib.sha256(inputs['populated']).hexdigest() == module['POPULATED_SHA']
assert "deadline = min(started + 5, overall_deadline)" in source
assert "byte_cap = 65536" in source and "len(payload) > 1048576" in source
assert "'--dry-run', '--json'" in source
assert "args += ['--mode', mode]" in source
backup = json.loads(inputs['empty'])
strict = module['exact']
assert strict(backup, copy.deepcopy(backup))
wrong_type = copy.deepcopy(backup)
wrong_type['data']['settings']['rememberVariableValues'] = 1
assert not strict(backup, wrong_type)
missing = copy.deepcopy(backup)
del missing['data']['settings']['trigger']
assert not strict(backup, missing)
extra = copy.deepcopy(backup)
extra['unexpected'] = None
assert not strict(backup, extra)
fixture = json.loads(module['FIXTURE'].read_bytes())['library']
changed = copy.deepcopy(fixture)
changed['prompts'][0]['versions'][0]['content'] += 'changed history'
assert not strict(fixture, changed)
receipt = module['settings_receipt']
assert receipt(b'', b'Settings restored. Current prompts and history were kept.\n')
assert not receipt(b'', b'Imported (merge-update): 0 added, 0 merged.\n')
assert not receipt(b'unexpected stdout', b'Settings restored. Current prompts and history were kept.\n')
legacy = module['legacy_destination'](fixture)
assert 'body' not in legacy['prompts'][0]
assert legacy['prompts'][0]['variables']['unused_authored'] == {'name': 'unused_authored', 'required': False, 'inputKind': 'text'}
assert legacy['prompts'][0]['versions'] == fixture['prompts'][0]['versions']
assert fixture['prompts'][0].get('body') and fixture['prompts'][0]['variables'] == {}
print('20 pure source/input/exactness/receipt/legacy controls passed; no product execution')
