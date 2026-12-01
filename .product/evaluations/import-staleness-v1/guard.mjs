import { build } from "esbuild";
import { chromium } from "playwright-core";
import { resolve } from "node:path";

const source = resolve(process.argv[2] ?? process.cwd());
const bundle = await build({
  stdin: {
    contents: `export { promptRepository as repository, createPromptFromCommand as prompt } from "./src/shared/storage/promptRepository.ts"; export { db } from "./src/shared/storage/db.ts";`,
    resolveDir: source,
    sourcefile: "import-guard-evaluation.ts"
  },
  bundle: true,
  write: false,
  format: "iife",
  globalName: "PromptDeckGuard",
  platform: "browser"
});
const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
try {
  const page = await browser.newPage();
  await page.route("http://promptdeck.test/", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Import guard evaluation</title>" }));
  await page.goto("http://promptdeck.test/");
  await page.evaluate(() => {
    globalThis.chrome = { storage: { local: { set: async () => {} } } };
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const { repository, db, prompt } = PromptDeckGuard;
    const records = [];
    const fixture = (id) => ({ ...prompt(`/${id}`), title: "Duplicate title" });
    const snapshot = () => repository.list();
    const reset = async (rows) => {
      await db.meta.put({ key: "seeded", value: true });
      await repository.replaceAll(rows);
      return snapshot();
    };
    const record = (name, passed, observed) => records.push({ name, passed, observed });
    const base = [fixture("alpha"), fixture("beta")];

    let expected = await reset(base);
    const fresh = [...expected, fixture("fresh")];
    await repository.replaceAll(fresh, [...expected].reverse());
    record("fresh unordered expected rows apply", (await snapshot()).length === 3, { count: (await snapshot()).length });

    for (const change of ["addition", "edit", "deletion", "usage"]) {
      expected = await reset(base);
      if (change === "addition") await repository.save(fixture("added"), { minorEdit: true });
      if (change === "edit") await repository.save({ ...expected[0], title: "Edited in another tab" }, { minorEdit: true, content: "Edited body" });
      if (change === "deletion") await repository.delete(expected[0].id);
      if (change === "usage") await repository.recordUsage(expected[0].id, "synthetic.invalid");
      const before = await snapshot();
      let rejected = false;
      try { await repository.replaceAll([], expected); } catch (error) { rejected = error.message.includes("Review the refreshed import preview"); }
      const after = await snapshot();
      record(`stale ${change} rejects without write`, rejected && JSON.stringify(before) === JSON.stringify(after), { rejected, count: after.length });
    }

    expected = await reset(base);
    const attempts = await Promise.allSettled([
      repository.replaceAll([...expected, fixture("first-winner")], expected),
      repository.replaceAll([...expected, fixture("second-winner")], expected)
    ]);
    record("concurrent guarded changing replacements serialize", attempts.filter((entry) => entry.status === "fulfilled").length === 1 && (await snapshot()).length === 3, { statuses: attempts.map((entry) => entry.status), ids: (await snapshot()).map((entry) => entry.id) });

    await reset(base);
    await repository.replaceAll([]);
    record("legacy unguarded replacement retains contract", (await snapshot()).length === 0, { count: (await snapshot()).length });
    await repository.replaceAll([fixture("after-empty")], []);
    record("empty expected snapshot applies", (await snapshot())[0]?.id === "after-empty", { count: (await snapshot()).length });

    expected = await reset([fixture("é"), fixture("e\u0301")]);
    await repository.replaceAll(expected, [...expected].reverse());
    record("Unicode-distinct IDs compare independently of input order", (await snapshot()).length === 2, { ids: (await snapshot()).map((row) => row.id) });

    expected = await reset(base);
    const notification = chrome.storage.local.set;
    chrome.storage.local.set = async () => { throw new Error("synthetic notification failure"); };
    let reportedCommitted = false;
    try { await repository.replaceAll([fixture("committed")], expected); } catch (error) { reportedCommitted = error.message.startsWith("Prompts were imported"); }
    chrome.storage.local.set = notification;
    record("notification failure reports committed replacement", reportedCommitted && (await snapshot())[0]?.id === "committed", { reportedCommitted, ids: (await snapshot()).map((row) => row.id) });

    const large = Array.from({ length: 5000 }, (_, index) => fixture(`large-${index}`));
    expected = await reset(large);
    const rekeyed = expected.map((row) => Object.fromEntries(Object.entries(row).reverse())).reverse();
    const started = performance.now();
    await repository.replaceAll(expected, rekeyed);
    const elapsedMs = performance.now() - started;
    record("five thousand records tolerate ordering differences", (await snapshot()).length === 5000, { count: (await snapshot()).length, elapsedMs });
    return { evidenceType: "synthetic", engine: navigator.userAgent, nativeIndexedDb: true, passed: records.filter((entry) => entry.passed).length, total: records.length, records };
  });
  console.log(JSON.stringify(result, null, 2));
  if (result.passed !== result.total) process.exitCode = 1;
} finally {
  await browser.close();
}
