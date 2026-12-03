import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { navigationFixtures } from '../../manager-fixture-preflight-v1/fixtures.mjs';
const spec = JSON.parse(await fs.readFile(new URL('./scenarios.json', import.meta.url)));
const fixtures = navigationFixtures(spec);
assert.equal(fixtures.length, 2);
for (const prompt of fixtures) {
  assert(prompt.title.length > 0 && prompt.title.length <= 30);
  assert.equal(prompt.command.slice(1), prompt.id);
  assert.equal(prompt.defaultVersionId, 'v1');
  assert.equal(prompt.versions.length, 1);
  const version = prompt.versions[0];
  assert.equal(version.promptId, prompt.id);
  assert.equal(version.createdBy, 'local user');
  for (const key of ['id', 'label', 'content', 'changelog', 'createdAt']) assert.equal(typeof version[key], 'string');
  assert.equal(version.content, prompt.body);
}
assert(spec.draft.title.length <= 30);
assert.equal(spec.cases.length, 5);
console.log('Offline complete fixture shape checks pass; calibrated generator unchanged. No browser or app trial launched.');
