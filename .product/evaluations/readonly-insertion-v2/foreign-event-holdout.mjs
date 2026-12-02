import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [dist, revision, output] = process.argv.slice(2);
if (!dist || !revision || !output) throw new Error("Usage: foreign-event-holdout.mjs DIST REVISION OUTPUT");
const bundle = await readFile(join(dist, "content/index.js"), "utf8");
const server = createServer((_request, response) => {
  response.setHeader("content-type", "text/html");
  response.end("<!doctype html><title>Field event ownership</title><input id=draft><input id=other readonly value=output>");
});
const report = {
  revision, contentSha256: createHash("sha256").update(bundle).digest("hex"),
  evidence: "Synthetic production content with mocked ready runtime in isolated headless Chromium",
  cases: []
};
let browser;
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  for (const mode of ["foreign-input", "foreign-enter", "active-readonly-enter"]) {
    const context = await browser.newContext();
    try {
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
        window.usage = [];
        window.insertions = [];
        window.copies = 0;
        window.chrome = {
          runtime: {
            sendMessage(message, reply) {
              if (message.type === "PROMPTS_LIST") reply({ ok: true, data: [prompt] });
              else if (message.type === "SETTINGS_GET") reply({ ok: true, data: settings });
              else {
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
          const draft = document.getElementById("draft");
          const other = document.getElementById("other");
          const root = document.getElementById("promptdeck-root").shadowRoot;
          return {
            text: draft.value, selection: [draft.selectionStart, draft.selectionEnd], readonly: draft.readOnly,
            other: other.value, focus: document.activeElement?.id, hidden: root.querySelector(".pd-root").hidden,
            usage: [...window.usage], insertions: [...window.insertions], clipboard: window.copies
          };
        };
      });
      await page.addScriptTag({ content: bundle });
      await page.locator("#draft").pressSequentially(";;alpha");
      await page.waitForFunction(() => {
        const root = document.getElementById("promptdeck-root")?.shadowRoot;
        return root?.querySelector(".pd-title")?.textContent === "Alpha prompt";
      });
      const initial = await page.evaluate(() => window.snapshot());
      if (mode === "active-readonly-enter") {
        await page.evaluate(() => { document.getElementById("draft").readOnly = true; });
        await page.keyboard.press("Enter");
      } else {
        await page.evaluate(currentMode => {
          const other = document.getElementById("other");
          const event = currentMode === "foreign-input"
            ? new InputEvent("input", { bubbles: true, data: "output", inputType: "insertText" })
            : new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
          other.dispatchEvent(event);
        }, mode);
      }
      const action = await page.evaluate(() => window.snapshot());
      if (mode !== "active-readonly-enter") await page.keyboard.press("Enter");
      await page.waitForTimeout(200);
      const after = await page.evaluate(() => window.snapshot());
      const expectedForeign = mode !== "active-readonly-enter";
      const checks = {
        immediateDraft: action.text === initial.text && action.selection.join() === initial.selection.join() &&
          action.focus === "draft" && action.usage.length === 0 && action.insertions.length === 0,
        immediatePalette: action.hidden === !expectedForeign,
        finalDraft: after.text === (expectedForeign ? "BODY_alpha" : ";;alpha") &&
          after.selection.join() === (expectedForeign ? "10,10" : "7,7") && after.focus === "draft" && after.other === "output",
        effects: after.usage.join() === (expectedForeign ? "alpha" : "") &&
          after.insertions.join() === (expectedForeign ? "draft" : "") && after.clipboard === 0
      };
      report.cases.push({ mode, initial, action, after, checks, pass: Object.values(checks).every(Boolean) });
    } finally {
      await context.close();
    }
  }
} catch (error) {
  report.error = String(error.stack || error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
  report.ownedResourcesClosed = true;
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
}
console.log(`${report.cases.filter(row => row.pass).length}/${report.cases.length} cases`);
