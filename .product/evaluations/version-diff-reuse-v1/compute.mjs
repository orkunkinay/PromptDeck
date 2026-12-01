import { build } from 'esbuild';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { fixture } from './fixture.mjs';
const [source, revision] = process.argv.slice(2);
const bundle = await build({ entryPoints: [resolve(source, 'src/shared/versioning/versionService.ts')], bundle: true,
  format: 'esm', platform: 'node', write: false });
const { diffLines } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);
const prompt = fixture(3000), left = prompt.versions[0].content, right = prompt.versions[1].content;
const results = [];
for (const [name, other] of [['equal', left], ['unequal', right]]) {
  const samplesMs = [];
  let rows;
  for (let repeat = 0; repeat < 6; repeat++) {
    const start = performance.now(); rows = diffLines(left, other);
    if (repeat) samplesMs.push(performance.now() - start);
  }
  results.push({ name, samplesMs, rowCount: rows.length,
    rowsSha256: createHash('sha256').update(JSON.stringify(rows)).digest('hex'), rows });
}
console.log(JSON.stringify({ evidenceType: 'synthetic-pure-compute', revision, node: process.version, results }, null, 2));
