import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { makeLibrary } from '../sidebar-rendering-v1/fixtures.mjs';
const [source, revision] = process.argv.slice(2);
const { searchPrompts } = await import(pathToFileURL(resolve(source, 'src/shared/search/fuzzySearch.ts')).href);
const results = [];
for (const size of [100, 5000]) {
  const library = makeLibrary(size, 4096);
  for (const query of ['Synthetic prompt', '']) {
    const samples = [];
    let found;
    for (let repeat = 0; repeat < 6; repeat++) {
      const start = performance.now();
      found = searchPrompts(library, query);
      const elapsed = performance.now() - start;
      if (repeat) samples.push(elapsed);
    }
    results.push({ size, query, samplesMs: samples, count: found.length,
      orderedIdsSha256: createHash('sha256').update(JSON.stringify(found.map(x => x.prompt.id))).digest('hex') });
  }
}
console.log(JSON.stringify({ evidenceType: 'synthetic-pure-core-not-browser', revision,
  fixtureSha256: createHash('sha256').update(readFileSync(new URL('../sidebar-rendering-v1/fixtures.mjs', import.meta.url))).digest('hex'), results }, null, 2));
