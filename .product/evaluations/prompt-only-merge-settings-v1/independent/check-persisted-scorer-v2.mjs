import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expectedStored, exactStored, score } from './persisted-scorer-v2.mjs';
const fixture = JSON.parse(fs.readFileSync(new URL('./fixture.json', import.meta.url)));
const prompts = [...fixture.beforePrompts, ...fixture.backup.data.prompts];
const exact = prompts.map(expectedStored);
assert.equal(exactStored(exact, prompts), true);
for (const alter of [
  x => { x[0].commandTokens[0] = '/wrong'; },
  x => { delete x[0].commandTokens; },
  x => { x[0].versions[0].content = 'WRONG VERSION'; },
  x => { x[0].body = 'WRONG BODY'; },
  x => { x[0].unexpectedField = true; },
  x => { x[0].commandTokens.reverse(); },
  x => { x[0].commandTokens.push(x[0].commandTokens[0]); }
]) { const changed = structuredClone(exact); alter(changed); assert.equal(exactStored(changed, prompts), false); }
assert.deepEqual(expectedStored({ command: '/ABC', aliases: ['/def', '/ABC', '/DEF', '/ghi'] }).commandTokens, ['/abc', '/def', '/ghi']);
const raw = JSON.parse(gunzipSync(fs.readFileSync(new URL('./baseline-first/first.raw.json.gz', import.meta.url))));
const result = score(raw, fixture);
assert.equal(result.validCompleteSequence, true);
assert.equal(result.originalPassed, 0);
assert.deepEqual(result.arms.map(a => a.originalChecks), raw.arms.map(a => a.checks));
assert.equal(result.calibratedPassed, 2);
assert.deepEqual(result.arms.map(a => a.calibratedPassed), [false, true, true]);
console.log('Pure scorer controls pass: exact positive, seven corruptions rejected, token order/dedup, original 0/3 retained, prospective calibrated 2/3. No browser launches.');
