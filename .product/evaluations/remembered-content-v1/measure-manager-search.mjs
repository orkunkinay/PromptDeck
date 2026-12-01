import { build } from "esbuild";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { makeLibrary, effectiveContent } from "./fixtures.mjs";

const source = resolve(process.argv[2] ?? process.cwd());
const output = resolve(process.argv[3] ?? "/tmp/promptdeck-manager-search-component.json");
const scenarios = JSON.parse(await readFile(new URL("./scenarios.json", import.meta.url), "utf8"));
const temporary = await mkdtemp(join(tmpdir(), "promptdeck-manager-search-"));
const result = {
  evidenceType: "synthetic",
  scope: "Node component validation, excluding browser rendering and human task time.",
  sourceHashes: {},
  cases: [],
  performance: []
};
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const percentile = (samples, fraction) => {
  const sorted = [...samples].sort((left, right) => left - right);
  return +sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)].toFixed(3);
};

try {
  for (const [name, relative] of [
    ["manager", "src/options/searchManagerPrompts.ts"],
    ["metadata", "src/shared/search/fuzzySearch.ts"]
  ]) {
    result.sourceHashes[relative] = hash(await readFile(join(source, relative)));
    await build({
      entryPoints: [join(source, relative)], outfile: join(temporary, name + ".mjs"),
      bundle: true, platform: "node", format: "esm", logLevel: "silent"
    });
  }
  const { searchManagerPrompts } = await import(pathToFileURL(join(temporary, "manager.mjs")));
  const { searchPrompts } = await import(pathToFileURL(join(temporary, "metadata.mjs")));
  const data = makeLibrary(100, scenarios.minimumDefaultCharacters);
  for (const entry of scenarios.cases) {
    const metadata = searchPrompts(data, entry.query);
    const found = searchManagerPrompts(data, entry.query);
    const additions = entry.contentIds.filter((id) => !metadata.some(({ prompt }) => prompt.id === id));
    const expectedIds = [...metadata.map(({ prompt }) => prompt.id), ...additions];
    const actualIds = found.map(({ prompt }) => prompt.id);
    result.cases.push({
      id: entry.id,
      actualIds,
      expectedIds,
      passed: JSON.stringify(actualIds) === JSON.stringify(expectedIds) &&
        JSON.stringify(found.slice(0, metadata.length)) === JSON.stringify(metadata) &&
        found.slice(metadata.length).every(({ reason }) => reason === "content")
    });
  }
  for (const size of scenarios.sizes) {
    const data = makeLibrary(size, scenarios.minimumDefaultCharacters);
    for (const query of scenarios.performanceQueries) {
      for (let index = 0; index < scenarios.warmup; index++) searchManagerPrompts(data, query);
      globalThis.gc?.();
      const heapBefore = process.memoryUsage().heapUsed;
      const cpuBefore = process.cpuUsage();
      const samples = [];
      let resultCount;
      for (let index = 0; index < scenarios.repeats; index++) {
        const start = performance.now();
        resultCount = searchManagerPrompts(data, query).length;
        samples.push(performance.now() - start);
      }
      const cpu = process.cpuUsage(cpuBefore);
      globalThis.gc?.();
      result.performance.push({
        size, query, resultCount, medianMs: percentile(samples, .5), p95Ms: percentile(samples, .95),
        cpuMs: +(cpu.user / 1000 + cpu.system / 1000).toFixed(3),
        retainedHeapChangeBytes: process.memoryUsage().heapUsed - heapBefore,
        forcedGc: typeof globalThis.gc === "function",
        totalDefaultCharacters: data.reduce((sum, prompt) => sum + effectiveContent(prompt).length, 0)
      });
    }
  }
  result.passed = result.cases.every(({ passed }) => passed);
  await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({ output, passed: result.passed, caseCount: result.cases.length }, null, 2));
} finally {
  await rm(temporary, { recursive: true, force: true });
}
