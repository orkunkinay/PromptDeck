import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [dist, revision, output] = process.argv.slice(2);
if (!dist || !revision || !output) throw new Error("Usage: equivalent-trigger.mjs DIST REVISION OUTPUT");
const bundle = await readFile(join(dist, "content/index.js"), "utf8");
const server = createServer((_request, response) => {
  response.setHeader("content-type", "text/html");
  response.end("<!doctype html><title>Equivalent browser trigger</title><textarea id=draft></textarea>");
});
const report = {
  revision, contentSha256: createHash("sha256").update(bundle).digest("hex"),
  evidence: "Synthetic production bundle with controlled settings callback in isolated headless Chromium",
  cases: []
};
const scenarios = [
  { id: "startup-empty-ready", initial: "", queued: false },
  { id: "startup-empty-queued", initial: "", queued: true },
  { id: "refresh-empty-to-default", initial: "", next: ";;" },
  { id: "refresh-default-to-empty", initial: ";;", next: "" }
];
let browser;
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  for (const scenario of scenarios) {
    const context = await browser.newContext({ permissions: [] });
    try {
      const page = await context.newPage();
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.evaluate(initial => {
        const body = "BODY_alpha";
        const prompt = {
          id: "alpha", title: "Alpha prompt", command: "/alpha", aliases: [], tags: [], description: "",
          body, defaultVersionId: "v1", versions: [{ id: "v1", content: body, isDefault: true }],
          variants: [], variables: {}, createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z", usageCount: 0
        };
        const settings = { schemaVersion: 1, trigger: initial, insertionMode: "prefer-direct", disabledHosts: [] };
        window.held = [];
        window.deliveries = [];
        window.usage = [];
        window.insertions = [];
        window.copies = 0;
        let storageChanged;
        window.chrome = {
          runtime: {
            sendMessage(message, reply) {
              if (message.type === "PROMPTS_LIST") reply({ ok: true, data: [prompt] });
              else if (message.type === "SETTINGS_GET") window.held.push(reply);
              else {
                if (message.type === "PROMPTS_RECORD_USAGE") window.usage.push(message.id);
                reply({ ok: true });
              }
            }
          },
          storage: { onChanged: { addListener(listener) { storageChanged = listener; } } }
        };
        window.release = () => {
          window.deliveries.push(settings.trigger);
          window.held.shift()({ ok: true, data: { ...settings } });
        };
        window.refresh = next => {
          settings.trigger = next;
          storageChanged({ "promptdeck.state": { oldValue: {}, newValue: {} } }, "local");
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
          const field = document.getElementById("draft");
          const shadow = document.getElementById("promptdeck-root").shadowRoot;
          return {
            text: field.value, selection: [field.selectionStart, field.selectionEnd], focus: document.activeElement?.id,
            hidden: shadow.querySelector(".pd-root").hidden, title: shadow.querySelector(".pd-title").textContent,
            held: window.held.length, delivered: [...window.deliveries],
            usage: [...window.usage], insertions: [...window.insertions], clipboard: window.copies
          };
        };
      }, scenario.initial);
      await page.addScriptTag({ content: bundle });
      await page.waitForFunction(() => window.held.length === 1);
      if (scenario.next !== undefined) await page.evaluate(() => window.release());
      await page.locator("#draft").pressSequentially(";;alpha");
      await page.locator(".pd-root").waitFor({ state: "visible" });
      if (scenario.next !== undefined) {
        await page.waitForFunction(() => window.snapshot().title === "Alpha prompt");
        await page.evaluate(next => window.refresh(next), scenario.next);
        await page.waitForFunction(() => window.held.length === 1);
      }
      const before = await page.evaluate(() => window.snapshot());
      if (scenario.queued) await page.keyboard.press("Enter");
      await page.evaluate(() => window.release());
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const resumed = await page.evaluate(() => window.snapshot());
      if (!scenario.queued) await page.keyboard.press("Enter");
      await page.waitForTimeout(200);
      const after = await page.evaluate(() => window.snapshot());
      const checks = {
        priorDraft: before.text === ";;alpha" && before.selection.join() === "7,7" && before.focus === "draft" && before.held === 1,
        deliveredRawSettings: JSON.stringify(after.delivered) === JSON.stringify(
          scenario.next === undefined ? [scenario.initial] : [scenario.initial, scenario.next]
        ),
        exactInsertion: after.text === "BODY_alpha" && after.selection.join() === "10,10" && after.focus === "draft",
        oneOwnedEffect: after.usage.join() === "alpha" && after.insertions.join() === "draft" && after.clipboard === 0,
        preservedUntilAction: scenario.queued || (!resumed.hidden && resumed.text === before.text && resumed.usage.length === 0)
      };
      report.cases.push({ scenario, before, resumed, after, checks, pass: Object.values(checks).every(Boolean) });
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
