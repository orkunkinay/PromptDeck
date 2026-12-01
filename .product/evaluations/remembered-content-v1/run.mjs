import { build } from "esbuild";
import { chromium } from "playwright-core";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { makeLibrary, referenceContentMatches, effectiveContent } from "./fixtures.mjs";

const source = resolve(process.argv[2] ?? process.cwd());
const output = resolve(process.argv[3] ?? "/tmp/promptdeck-remembered-content.json");
const extension = resolve(process.argv[4] ?? join(source, "dist"));
const definitionsPath = new URL("./scenarios.json", import.meta.url);
const fixturesPath = new URL("./fixtures.mjs", import.meta.url);
const scenarios = JSON.parse(await readFile(definitionsPath, "utf8"));
const temporary = await mkdtemp(join(tmpdir(), "promptdeck-recall-"));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const result = {
  version: 1, evidenceType: "synthetic", measuredAt: new Date().toISOString(),
  sourceRevision: process.env.PROMPTDECK_EVAL_COMMIT ?? execFileSync("git", ["rev-parse", "HEAD"], { cwd: source, encoding: "utf8" }).trim(),
  environment: { node: process.version, platform: process.platform, arch: process.arch },
  scenariosSha256: hash(await readFile(definitionsPath)),
  fixturesSha256: hash(await readFile(fixturesPath)),
  sourceHashes: {}, cases: [], performance: [], manager: [],
  limits: [
    "Synthetic phrase tasks measure capability. Demand and human discoverability are unmeasured.",
    "The reference scan estimates unindexed content costs without changing product search.",
    "Browser latency includes automation overhead. Node CPU and heap exclude browser process costs."
  ]
};
let context;

function percentile(samples, fraction) {
  const sorted = [...samples].sort((left, right) => left - right);
  return +sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)].toFixed(3);
}

function measure(operation) {
  for (let index = 0; index < scenarios.warmup; index++) operation();
  const beforeHeap = process.memoryUsage().heapUsed;
  const beforeCpu = process.cpuUsage();
  const samples = [];
  for (let index = 0; index < scenarios.repeats; index++) {
    const start = performance.now();
    operation();
    samples.push(performance.now() - start);
  }
  const cpu = process.cpuUsage(beforeCpu);
  return { medianMs: percentile(samples, .5), p95Ms: percentile(samples, .95),
    cpuMs: +(cpu.user / 1000 + cpu.system / 1000).toFixed(3),
    heapChangeBytes: process.memoryUsage().heapUsed - beforeHeap };
}

try {
  for (const file of ["src/shared/search/fuzzySearch.ts", "src/options/main.tsx"]) {
    result.sourceHashes[file] = hash(await readFile(join(source, file)));
  }
  const bundle = join(temporary, "metadata-search.mjs");
  await build({ entryPoints: [join(source, "src/shared/search/fuzzySearch.ts")],
    outfile: bundle, bundle: true, format: "esm", platform: "node", logLevel: "silent" });
  const { searchPrompts } = await import(pathToFileURL(bundle));
  const data = makeLibrary(100, scenarios.minimumDefaultCharacters);
  for (const entry of scenarios.cases) {
    const metadataIds = searchPrompts(data, entry.query, "example.test").map(({ prompt }) => prompt.id);
    const referenceIds = referenceContentMatches(data, entry.query);
    const additions = entry.contentIds.filter((id) => !metadataIds.includes(id));
    result.cases.push({
      id: entry.id, query: entry.query, metadataIds, referenceIds,
      expectedManagerIds: [...metadataIds, ...additions],
      oracleMatchesDeclaredFixture: JSON.stringify([...referenceIds].sort()) === JSON.stringify([...entry.contentIds].sort()),
      metadataFirstPassed: entry.metadataFirst === undefined || metadataIds[0] === entry.metadataFirst
    });
  }
  for (const size of scenarios.sizes) {
    const library = makeLibrary(size, scenarios.minimumDefaultCharacters);
    for (const query of scenarios.performanceQueries) {
      result.performance.push({
        size, query, totalDefaultCharacters: library.reduce((sum, prompt) => sum + effectiveContent(prompt).length, 0),
        metadata: measure(() => searchPrompts(library, query)),
        unindexedReferenceScan: measure(() => referenceContentMatches(library, query))
      });
    }
  }
  context = await chromium.launchPersistentContext(join(temporary, "profile"), {
    headless: true, executablePath: process.env.PROMPTDECK_CHROMIUM ?? chromium.executablePath(),
    args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
    viewport: { width: 1280, height: 900 }
  });
  result.environment.chromium = context.browser()?.version() ?? null;
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const manager = await context.newPage();
  manager.setDefaultTimeout(10_000);
  await manager.goto("chrome-extension://" + new URL(worker.url()).host + "/src/options/index.html");
  await manager.getByLabel("Prompt title", { exact: true }).waitFor();
  const search = manager.getByRole("textbox", { name: "Search prompts", exact: true });

  async function seed(library) {
    await manager.evaluate(async (prompts) => {
      await new Promise((done, reject) => {
        const opening = indexedDB.open("PromptDeckDB");
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const database = opening.result;
          const transaction = database.transaction("prompts", "readwrite");
          const store = transaction.objectStore("prompts");
          store.clear();
          for (const prompt of prompts) store.put({ ...prompt, commandTokens: [prompt.command, ...prompt.aliases] });
          transaction.oncomplete = () => { database.close(); done(); };
          transaction.onerror = () => reject(transaction.error);
        };
      });
    }, library);
    await manager.reload();
    await manager.getByLabel("Prompt title", { exact: true }).waitFor();
  }
  async function queryManager(query) {
    await search.fill(query);
    await manager.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    return manager.locator(".pd-sidebar-prompts button").evaluateAll((buttons) =>
      buttons.map((button) => button.querySelector("div.mt-1")?.textContent?.trim().replace(/^\//, "")));
  }
  await seed(data);
  for (const entry of scenarios.cases.filter(({ browser }) => browser)) {
    const start = performance.now();
    const ids = await queryManager(entry.query);
    const expected = result.cases.find(({ id }) => id === entry.id).expectedManagerIds;
    result.manager.push({
      id: entry.id, query: entry.query, ids, expectedIds: expected,
      passed: JSON.stringify(ids) === JSON.stringify(expected),
      elapsedMs: +(performance.now() - start).toFixed(3)
    });
  }
  result.managerPerformance = [];
  result.managerCommonPhrase = [];
  for (const size of scenarios.sizes) {
    await seed(makeLibrary(size, scenarios.minimumDefaultCharacters));
    const samples = [];
    for (let index = 0; index < scenarios.repeats; index++) {
      const query = scenarios.performanceQueries[index % 3];
      const start = performance.now();
      await queryManager(query);
      samples.push(performance.now() - start);
    }
    result.managerPerformance.push({ size, medianMs: percentile(samples, .5), p95Ms: percentile(samples, .95), samples });
    const commonStart = performance.now();
    const commonIds = await queryManager("return clear next steps");
    result.managerCommonPhrase.push({
      size, query: "return clear next steps", count: commonIds.length,
      expectedCount: Math.max(0, size - 12),
      passed: commonIds.length === Math.max(0, size - 12),
      elapsedMs: +(performance.now() - commonStart).toFixed(3)
    });
  }
  result.summary = {
    declaredOraclePassed: result.cases.filter(({ oracleMatchesDeclaredFixture }) => oracleMatchesDeclaredFixture).length,
    cases: result.cases.length,
    managerPassed: result.manager.filter(({ passed }) => passed).length,
    managerTotal: result.manager.length
  };
  await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({ output, summary: result.summary, managerPerformance: result.managerPerformance.map(({ samples, ...record }) => record) }, null, 2));
} finally {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
}
