import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { build, stop } from 'esbuild';
import { makeLibrary } from '../sidebar-rendering-v1/fixtures.mjs';

const [sourceArgument, revision, output] = process.argv.slice(2);
assert(sourceArgument && /^[a-f0-9]{40}$/.test(revision ?? '') && output, 'EXACT_SOURCE EXACT_REVISION NEW_JSON required');
const source = await fs.realpath(sourceArgument);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fixturePath = '.product/evaluations/sidebar-rendering-v1/fixtures.mjs';
const inputs = {};
async function verifyInput(file, actual) {
  const expected = execFileSync('git', ['show', `${revision}:${file}`]);
  assert(expected.equals(actual), file);
  inputs[file] = sha(actual);
}

const records = makeLibrary(5000, 4096).map((prompt, index) => {
  if (index % 5 !== 0) return prompt;
  const [older] = prompt.versions;
  const body = prompt.body + '\nReview {{topic}}.';
  return {
    ...prompt, body, aliases: [`${prompt.command}-alias`], tags: ['review'], defaultVersionId: 'v2',
    variables: { topic: { name: 'topic', inputKind: 'select', required: true, options: ['intent', 'execution'], defaultValue: 'intent' } },
    versions: [{ ...older, isDefault: false }, { ...older, id: 'v2', content: body, label: 'Current default' }]
  };
});
const fixtureSha256 = sha(JSON.stringify(records));
const report = { kind: 'Exact effective backup validator source-loop capacity', revision, platform: process.platform,
  arch: process.arch, node: process.version, inputHashes: inputs, records: records.length,
  versions: records.reduce((total, prompt) => total + prompt.versions.length, 0), fixtureSha256, warmups: 2,
  samplesMs: [], requiredUnder50ms: 4, browserWorkflowMeasured: false };
const outputFile = await fs.open(output, 'wx', 0o600);
try {
  await verifyInput(fixturePath, await fs.readFile(fixturePath));
  const bundled = await build({ absWorkingDir: source, entryPoints: ['src/shared/models/validatePrompt.ts'],
    platform: 'node', format: 'esm', bundle: true, write: false, metafile: true, logLevel: 'silent' });
  for (const relative of Object.keys(bundled.metafile.inputs)) {
    assert(relative.startsWith('src/') && !relative.includes('..'), relative);
    await verifyInput(relative, await fs.readFile(path.join(source, relative)));
  }
  const { isPrompt } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString('base64')}`);
  for (let warmup = 0; warmup < report.warmups; warmup += 1) assert(records.every(isPrompt));
  for (let sample = 0; sample < 5; sample += 1) {
    const started = performance.now();
    const valid = records.every(isPrompt);
    report.samplesMs.push(performance.now() - started);
    assert(valid);
  }
  report.samplesUnder50ms = report.samplesMs.filter(time => time < 50).length;
  const invalidLast = structuredClone(records.at(-1));
  invalidLast.versions[0].changelog = 42;
  assert.equal([...records.slice(0, -1), invalidLast].every(isPrompt), false);
  assert.equal(sha(JSON.stringify(records)), fixtureSha256);
  report.invalidLastRejected = true;
  report.fixtureUnchanged = true;
  report.pass = report.samplesUnder50ms >= report.requiredUnder50ms;
} catch (error) {
  report.error = String(error.stack ?? error);
  report.pass = false;
} finally {
  stop();
  await outputFile.writeFile(JSON.stringify(report, null, 2) + '\n');
  await outputFile.close();
}
console.log(JSON.stringify({ pass: report.pass, records: report.records, versions: report.versions, samplesMs: report.samplesMs }));
if (!report.pass) process.exitCode = 1;
