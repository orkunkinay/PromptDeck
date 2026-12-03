import fs from 'node:fs/promises';
import { sha } from '../popup-library-readiness-discovery-v1/preflight.mjs';
import { evaluateArm, completedSequenceValid } from './gates.mjs';
const [rawPath] = process.argv.slice(2);
if (!rawPath) throw Error('RAW_JSON required');
const bytes = await fs.readFile(rawPath);
const raw = JSON.parse(bytes);
const fixtures = JSON.parse(await fs.readFile(new URL('./fixtures.json', import.meta.url)));
const earlierRecovery = await fs.readFile(new URL('./earlier-recovery.json', import.meta.url), 'utf8');
const outcomes = [];
for (const arm of fixtures.cases) {
  const fileBytes = await fs.readFile(new URL(arm.file, import.meta.url));
  if (sha(fileBytes) !== fixtures.files[arm.file]) throw Error('Original fixture changed');
  const record = raw.cases.find(r => r.id === arm.id);
  outcomes.push({ id: arm.id, ...evaluateArm({ fixtures, arm, record: record ?? {}, fileText: fileBytes.toString('utf8'), earlierRecovery }) });
}
const valid = completedSequenceValid(raw, outcomes, fixtures.cases.length);
console.log(JSON.stringify({ kind: 'Prospective matched effective backup pre-write score',
  revision: raw.release.revision, rawSha256: sha(bytes), validObservation: valid,
  groups: [outcomes.filter(o => o.passed).length, outcomes.length], outcomes }, null, 2));
if (!valid) process.exitCode = 1;
