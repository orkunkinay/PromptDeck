import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { navigationFixtures } from '../../manager-fixture-preflight-v1/fixtures.mjs';
const [source, revision, optionsHash] = process.argv.slice(2);
if (!source || !revision || !optionsHash) throw new Error('SOURCE REVISION OPTIONS_SHA required');
const sha = b => createHash('sha256').update(b).digest('hex');
const scenarioURL = new URL('./scenarios.json', import.meta.url);
const generatorURL = new URL('../../manager-fixture-preflight-v1/fixtures.mjs', import.meta.url);
const spec = JSON.parse(await fs.readFile(scenarioURL));
const generator = await fs.readFile(generatorURL);
const fixtures = navigationFixtures(spec);
assert.deepEqual(spec.cases, ['cancel', 'affirmative', 'failed-read', 'held-input', 'held-focus', 'clean']);
for (const prompt of fixtures) {
  assert(prompt.title.length <= 30);
  assert.equal(prompt.command.slice(1), prompt.id);
  assert.equal(prompt.versions.length, 1);
  assert.equal(prompt.versions[0].createdBy, 'local user');
  assert.equal(typeof prompt.versions[0].changelog, 'string');
  assert.equal(prompt.versions[0].content, prompt.body);
}
const committed = execFileSync('git', ['show', `${revision}:src/options/main.tsx`]);
assert(committed.equals(await fs.readFile(path.join(source, 'src/options/main.tsx'))));
const html = await fs.readFile(path.join(source, 'dist/src/options/index.html'), 'utf8');
const asset = html.match(/src="([^"]+\.js)"/)[1].replace(/^\//, '');
assert.equal(sha(await fs.readFile(path.join(source, 'dist', asset))), optionsHash);
console.log(JSON.stringify({ kind: 'offline-path-git-package-fixture-preflight', revision, optionsSha256: optionsHash,
  generatorSha256: sha(generator), fixtureSha256: sha(Buffer.from(JSON.stringify(fixtures))),
  mainSourceSha256: sha(committed), sourceAndPathsVerified: true, browserLaunches: 0 }));
