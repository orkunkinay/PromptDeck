import { build } from "esbuild";
import { chromium } from "playwright-core";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE FULL_REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), here = path.dirname(fileURLToPath(import.meta.url));
const temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-usage-discovery-"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const now = new Date().toISOString();
const prompt = (id, title, usageCount, useCount) => ({
  id, title, command: "/" + id, aliases: [], tags: [], description: "Usage discovery fixture",
  defaultVersionId: "v1", body: "EXACT copied body\n", variables: {}, variants: [],
  versions: [{ id: "v1", promptId: id, label: "Original", content: "EXACT copied body\n", changelog: "Fixture", createdAt: now, createdBy: "local user", isDefault: true }],
  createdAt: now, updatedAt: now, usageCount,
  ...(useCount === undefined ? {} : { useCount }),
  lastUsedAt: now
});
const fixtures = [];
for (const usageCount of [0, 5, 20]) for (const useCount of [undefined, 0, 2]) {
  const id = "usage-" + usageCount + "-use-" + (useCount === undefined ? "absent" : useCount);
  const expectedNext = (useCount || usageCount || 0) + 1;
  fixtures.push({ id, targetCommand: "/usage-target", prompts: [
    prompt("usage-target", "Shared target", usageCount, useCount),
    prompt("usage-companion", "Shared companion", expectedNext, expectedNext)
  ] });
}
let browser;
try {
  const fixturePath = path.join(temporary, "fixtures.json");
  await fs.writeFile(fixturePath, JSON.stringify(fixtures));
  const template = await fs.readFile(path.join(here, "controlled.template.mjs"), "utf8");
  const contents = template.replace('"__PD_CORE__"', JSON.stringify(path.join(source, "src/core/index.ts"))).replace('"__PD_CLI__"', JSON.stringify(path.join(source, "src/cli/run.ts")));
  const controlled = path.join(temporary, "controlled.mjs");
  await build({ stdin: { contents, resolveDir: source, sourcefile: "usage-controlled.mjs" }, bundle: true, platform: "node", format: "esm", target: "node20", outfile: controlled, logLevel: "silent" });
  const nativeResult = await promisify(execFile)(process.execPath, [controlled, path.join(temporary, "library.json"), fixturePath], { maxBuffer: 2_000_000 });
  const fileResults = JSON.parse(nativeResult.stdout);
  const browserBundle = await build({ stdin: {
    contents: 'export {promptRepository as repository} from "./src/shared/storage/promptRepository.ts"; export {db} from "./src/shared/storage/db.ts"; export {searchPrompts} from "./src/shared/search/fuzzySearch.ts";',
    resolveDir: source, sourcefile: "usage-browser.ts"
  }, bundle: true, platform: "browser", format: "iife", globalName: "PromptDeckUsage", write: false });
  browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  const page = await browser.newPage();
  await page.route("http://promptdeck.test/", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Synthetic usage discovery</title>" }));
  await page.goto("http://promptdeck.test/");
  await page.evaluate(() => { globalThis.chrome = { storage: { local: { set: async () => {} } } }; });
  await page.addScriptTag({ content: browserBundle.outputFiles[0].text });
  const browserResults = await page.evaluate(async fixtures => {
    const { repository, db, searchPrompts } = PromptDeckUsage;
    const results = [];
    await db.meta.put({ key: "seeded", value: true });
    for (const fixture of fixtures) {
      await repository.replaceAll(fixture.prompts);
      const before = await repository.list();
      await repository.recordUsage("usage-target");
      const after = await repository.list();
      const ranking = searchPrompts(after, "shared").map(({ prompt, score, reason }) => ({ id: prompt.id, score, reason }));
      results.push({ id: fixture.id, before, after, ranking });
    }
    await db.delete();
    return results;
  }, fixtures);
  const counters = rows => rows.map(({ id, usageCount, useCount, lastUsedAt }) => ({ id, usageCount, useCount, lastUsedAt }));
  const comparisons = fixtures.map(fixture => {
    const file = fileResults.find(result => result.id === fixture.id), web = browserResults.find(result => result.id === fixture.id);
    const target = rows => rows.find(row => row.id === "usage-target");
    const fileTarget = target(file.after), browserTarget = target(web.after);
    return { id: fixture.id, input: counters(fixture.prompts), file: { status: file.status, copies: file.copies, stderr: file.stderr, counters: counters(file.after), ranking: file.ranking },
      browser: { counters: counters(web.after), ranking: web.ranking },
      checks: { oneSuccessfulCopy: file.status === 0 && JSON.stringify(file.copies) === JSON.stringify(["EXACT copied body\n"]),
        usageCountMatches: fileTarget.usageCount === browserTarget.usageCount, useCountMatches: fileTarget.useCount === browserTarget.useCount,
        rankingMatches: JSON.stringify(file.ranking) === JSON.stringify(web.ranking) },
      useCountDifference: fileTarget.useCount - browserTarget.useCount };
  });
  const sourcePaths = ["src/core/library.ts", "src/cli/run.ts", "src/shared/storage/promptRepository.ts", "src/shared/search/fuzzySearch.ts"];
  const hashes = await Promise.all(sourcePaths.map(async file => ({ path: file, sha256: sha(await fs.readFile(path.join(source, file))) })));
  const report = { revision, source, evidenceType: "synthetic tracked CLI IO with file-only copy boundary plus native Chromium IndexedDB repository", node: process.version, chromium: browser.version(),
    hashes, runnerSha256: sha(await fs.readFile(fileURLToPath(import.meta.url))), controlledDriverSha256: sha(await fs.readFile(path.join(here, "controlled.template.mjs"))),
    fixtureSha256: sha(await fs.readFile(fixturePath)), fileResults, browserResults, comparisons,
    summary: { cases: comparisons.length, successfulSingleCopies: comparisons.filter(row => row.checks.oneSuccessfulCopy).length,
      counterDiscrepancies: comparisons.filter(row => !row.checks.useCountMatches).length, orderingDifferences: comparisons.filter(row => row.file.ranking[0].id !== row.browser.ranking[0].id).length } };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ summary: report.summary, comparisons: comparisons.map(({ id, useCountDifference, checks, file, browser }) => ({ id, useCountDifference, checks, fileRanking: file.ranking, browserRanking: browser.ranking })) }, null, 2));
} finally {
  await browser?.close();
  await fs.rm(temporary, { recursive: true, force: true });
}
