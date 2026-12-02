import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "playwright-core";

const [dist, revision, output] = process.argv.slice(2);
if (!dist || !revision || !output) throw new Error("Usage: eventless-holdout.mjs DIST REVISION OUTPUT");
const bundle = await readFile(join(dist, "content/index.js"), "utf8");
const profile = await mkdtemp(join(tmpdir(), "pd-pending-eventless-"));
const server = createServer((_request, response) => {
  response.setHeader("content-type", "text/html");
  response.end("<!doctype html><title>Eventless host changes</title><textarea id=a></textarea><textarea id=b>Other draft</textarea>");
});
const cases = ["focus-only", "text-only", "selection-only", "unchanged"];
const report = {
  revision,
  artifactSha256: createHash("sha256").update(bundle).digest("hex"),
  evidence: "Synthetic production browser content artifact with held, mocked runtime reply",
  headless: true,
  cases: []
};
let context;
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath() });
  for (const mode of cases) {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(() => {
      const body = "BODY_alpha";
      const prompt = {
        id: "alpha", title: "Alpha prompt", command: "/alpha", aliases: [], tags: [], description: "",
        body, defaultVersionId: "v1", versions: [{ id: "v1", content: body, isDefault: true }],
        variants: [], variables: {}, createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z", usageCount: 0
      };
      const settings = { schemaVersion: 1, trigger: ";;", insertionMode: "prefer-direct", disabledHosts: [] };
      window.held = [];
      window.usage = [];
      window.insertions = [];
      window.copies = 0;
      window.chrome = {
        runtime: {
          sendMessage(message, reply) {
            if (message.type === "PROMPTS_LIST") {
              window.held.push(() => reply({ ok: true, data: [prompt] }));
            } else if (message.type === "SETTINGS_GET") {
              reply({ ok: true, data: settings });
            } else {
              if (message.type === "PROMPTS_RECORD_USAGE") window.usage.push(message.id);
              reply({ ok: true });
            }
          }
        }
      };
      const stopCopy = () => { window.copies += 1; throw new Error("Owned fixture forbids clipboard I/O"); };
      Object.defineProperty(navigator, "clipboard", { value: { write: stopCopy, writeText: stopCopy } });
      document.execCommand = command => {
        if (command === "copy") stopCopy();
        return false;
      };
      document.addEventListener("beforeinput", event => {
        if (event.data === body) window.insertions.push(event.target.id);
      });
      window.snapshot = () => {
        const read = id => {
          const field = document.getElementById(id);
          return [field.value, field.selectionStart, field.selectionEnd];
        };
        return {
          a: read("a"), b: read("b"), focus: document.activeElement?.id,
          usage: [...window.usage], insertions: [...window.insertions], copies: window.copies
        };
      };
    });
    await page.addScriptTag({ content: bundle });
    await page.waitForFunction(() => window.held.length === 1);
    const expected = await page.evaluate(currentMode => {
      const a = document.getElementById("a");
      const b = document.getElementById("b");
      a.focus();
      a.value = ";;alpha";
      a.setSelectionRange(7, 7);
      a.dispatchEvent(new InputEvent("input", { bubbles: true, data: ";;alpha", inputType: "insertText" }));
      a.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      if (currentMode === "focus-only") b.focus();
      if (currentMode === "text-only") {
        a.value = "newer draft";
        a.setSelectionRange(7, 7);
      }
      if (currentMode === "selection-only") a.setSelectionRange(0, 3);
      const snapshot = window.snapshot();
      window.held.shift()();
      return snapshot;
    }, mode);
    await page.waitForTimeout(200);
    const actual = await page.evaluate(() => window.snapshot());
    const expectedAfter = mode === "unchanged" ? {
      ...expected, a: ["BODY_alpha", 10, 10], usage: ["alpha"], insertions: ["a"]
    } : expected;
    report.cases.push({ mode, expected: expectedAfter, actual, pass: isDeepStrictEqual(actual, expectedAfter) });
    await page.close();
  }
} catch (error) {
  report.error = String(error.stack || error);
  process.exitCode = 1;
} finally {
  await context?.close();
  await new Promise(resolve => server.close(resolve));
  await rm(profile, { recursive: true, force: true });
  report.ownedResourcesClosed = true;
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
}
console.log(`${report.cases.filter(row => row.pass).length}/${report.cases.length} cases`);
