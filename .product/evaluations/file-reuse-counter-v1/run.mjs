import { build } from "esbuild";
import { chromium } from "playwright-core";
import { execFile } from "node:child_process";
import { promisify, isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE FULL_REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), here = path.dirname(fileURLToPath(import.meta.url));
const temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-counter-parity-"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const scenarioBytes = await fs.readFile(path.join(here, "scenarios.json")), scenarios = JSON.parse(scenarioBytes);
const now = new Date().toISOString();
const prompt = (id, title, usageCount, useCount) => ({
  id, title, command: "/" + id, aliases: id === "usage-target" ? ["/alias-target"] : [], tags: ["synthetic"],
  description: id === "usage-target" ? "Target metadata evidence" : "Companion metadata",
  defaultVersionId: "v2", body: scenarios.copyText,
  variables: {}, variants: [{ id: id + "-brief", promptId: id, name: "Brief", suffix: "brief", content: "BRIEF exact", createdAt: now, updatedAt: now }],
  versions: [
    { id: "v1", promptId: id, label: "Original", content: "EARLIER exact", changelog: "Fixture original", createdAt: now, createdBy: "local user" },
    { id: "v2", promptId: id, label: "Current", content: scenarios.copyText, changelog: "Fixture current", createdAt: now, createdBy: "local user", isDefault: true }
  ],
  createdAt: now, updatedAt: now, usageCount,
  ...(useCount === null ? {} : { useCount }), lastUsedAt: now
});
let browser;
try {
  const browserBundle = await build({ stdin: {
    contents: 'export {promptRepository as repository} from "./src/shared/storage/promptRepository.ts"; export {db} from "./src/shared/storage/db.ts"; export {searchPrompts} from "./src/shared/search/fuzzySearch.ts"; export {defaultSettings} from "./src/shared/settings/defaultSettings.ts";',
    resolveDir: source, sourcefile: "counter-parity-browser.ts"
  }, bundle: true, platform: "browser", format: "iife", globalName: "CounterParity", write: false });
  browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  const page = await browser.newPage();
  await page.route("http://promptdeck.test/", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Synthetic counter parity</title>" }));
  await page.goto("http://promptdeck.test/");
  await page.evaluate(() => { globalThis.chrome = { storage: { local: { set: async () => {} } } }; });
  await page.addScriptTag({ content: browserBundle.outputFiles[0].text });
  const settings = await page.evaluate(() => CounterParity.defaultSettings);
  const fixtures = [];
  for (const usageCount of scenarios.usageCounts) for (const useCount of scenarios.useCounts) {
    const expectedNext = (useCount || usageCount || 0) + 1;
    fixtures.push({ id: "usage-" + usageCount + "-use-" + (useCount === null ? "absent" : useCount), settings,
      prompts: [prompt("usage-target", "Shared target", usageCount, useCount), prompt("usage-companion", "Shared companion", expectedNext, expectedNext)] });
  }
  const fixturePath = path.join(temporary, "fixtures.json");
  await fs.writeFile(fixturePath, JSON.stringify({ fixtures, scenarios }));
  const template = await fs.readFile(path.join(here, "controlled.template.mjs"), "utf8");
  const contents = template.replace('"__PD_CORE__"', JSON.stringify(path.join(source, "src/core/index.ts"))).replace('"__PD_CLI__"', JSON.stringify(path.join(source, "src/cli/run.ts")));
  const controlled = path.join(temporary, "controlled.mjs");
  await build({ stdin: { contents, resolveDir: source, sourcefile: "counter-parity-controlled.mjs" }, bundle: true, platform: "node", format: "esm", target: "node20", outfile: controlled, logLevel: "silent" });
  const nativeResult = await promisify(execFile)(process.execPath, [controlled, path.join(temporary, "library.json"), fixturePath], { maxBuffer: 3_000_000 });
  const fileResults = JSON.parse(nativeResult.stdout);
  const browserResults = await page.evaluate(async ({ fixtures, scenarios }) => {
    const { repository, db, searchPrompts } = CounterParity;
    const searches = rows => Object.fromEntries(scenarios.queries.map(query => [query, searchPrompts(rows, query).map(({ prompt, score, reason }) => ({ id: prompt.id, score, reason }))]));
    const results = [];
    await db.meta.put({ key: "seeded", value: true });
    for (const fixture of fixtures) {
      await repository.replaceAll(fixture.prompts);
      const before = await repository.list(), beforeSearches = searches(before);
      const afterReads = await repository.list(), steps = [];
      for (let index = 0; index < scenarios.reusesPerCase; index++) {
        const startedAt = new Date().toISOString();
        await repository.recordUsage("usage-target");
        const finishedAt = new Date().toISOString(), prompts = await repository.list();
        steps.push({ step: index + 1, startedAt, finishedAt, prompts, searches: searches(prompts) });
      }
      results.push({ id: fixture.id, before, beforeSearches, readRowsUnchanged: JSON.stringify(before) === JSON.stringify(afterReads), steps });
    }
    await db.delete();
    return results;
  }, { fixtures, scenarios });
  const target = prompts => prompts.find(prompt => prompt.id === "usage-target");
  const authored = ({ usageCount, useCount, lastUsedAt, hostUseStats, commandTokens, ...prompt }) => prompt;
  const unchangedAuthored = (before, after) => before.length === after.length && before.every(prompt => isDeepStrictEqual(authored(prompt), authored(after.find(item => item.id === prompt.id))));
  const timestampWithin = (step, prompt) => Number.isFinite(Date.parse(prompt.lastUsedAt)) && Date.parse(prompt.lastUsedAt) >= Date.parse(step.startedAt) && Date.parse(prompt.lastUsedAt) <= Date.parse(step.finishedAt);
  const results = fixtures.map(fixture => {
    const file = fileResults.find(item => item.id === fixture.id), web = browserResults.find(item => item.id === fixture.id);
    const expectedFirst = (target(fixture.prompts).useCount || target(fixture.prompts).usageCount || 0) + 1;
    const checks = {
      readsAreObservational: file.observational.bytesUnchanged && web.readRowsUnchanged,
      printAndResolutionExact: file.observational.printStatus === 0 && isDeepStrictEqual(file.observational.printed, [scenarios.copyText]) && file.observational.resolvedId === "usage-target",
      initialSearchesMatch: isDeepStrictEqual(file.observational.searches, web.beforeSearches),
      twoSuccessfulSingleCopies: file.steps.length === 2 && file.steps.every(step => step.status === 0 && isDeepStrictEqual(step.copies, [scenarios.copyText])),
      counterParity: file.steps.every((step, index) => target(step.prompts).usageCount === target(web.steps[index].prompts).usageCount && target(step.prompts).useCount === target(web.steps[index].prompts).useCount),
      exactExpectedNextCounts: file.steps.every((step, index) => target(step.prompts).usageCount === target(fixture.prompts).usageCount + index + 1 && target(step.prompts).useCount === expectedFirst + index),
      secondIncrementsOnce: target(file.steps[1].prompts).usageCount === target(file.steps[0].prompts).usageCount + 1 && target(file.steps[1].prompts).useCount === target(file.steps[0].prompts).useCount + 1,
      authoredAndHistoryExact: file.steps.every(step => unchangedAuthored(file.before, step.prompts)) && web.steps.every(step => unchangedAuthored(web.before, step.prompts)),
      settingsExact: file.steps.every(step => isDeepStrictEqual(step.settings, fixture.settings)),
      timestampSemantics: file.steps.every(step => timestampWithin(step, target(step.prompts))) && web.steps.every(step => timestampWithin(step, target(step.prompts))),
      actualSearchParity: file.steps.every((step, index) => isDeepStrictEqual(step.searches, web.steps[index].searches))
    };
    return { id: fixture.id, checks, passed: Object.values(checks).every(Boolean), file, browser: web };
  });
  const sourcePaths = ["src/core/library.ts", "src/cli/run.ts", "src/shared/storage/promptRepository.ts", "src/shared/search/fuzzySearch.ts"];
  const hashes = await Promise.all(sourcePaths.map(async file => ({ path: file, sha256: hash(await fs.readFile(path.join(source, file))) })));
  const report = { revision, source, evidenceType: "synthetic tracked CLI file-recorder IO and native Chromium IndexedDB", node: process.version, chromium: browser.version(), hashes,
    runnerSha256: hash(await fs.readFile(fileURLToPath(import.meta.url))), driverSha256: hash(await fs.readFile(path.join(here, "controlled.template.mjs"))), scenarioSha256: hash(scenarioBytes), fixtureSha256: hash(await fs.readFile(fixturePath)),
    passed: results.filter(result => result.passed).length, total: results.length, results };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(({ id, checks, passed }) => ({ id, checks, passed })) }, null, 2));
} catch (error) {
  await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, observerError: { name: error.name, message: error.message, stack: error.stack } }, null, 2) + "\n");
  throw error;
} finally {
  await browser?.close();
  await fs.rm(temporary, { recursive: true, force: true });
}
