import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [dist, revision, output] = process.argv.slice(2);
if (!dist || !revision || !output) throw new Error("Usage: late-settings-holdout.mjs DIST REVISION OUTPUT");
const bundle = await readFile(join(dist, "content/index.js"), "utf8");
const server = createServer((_request, response) => {
  response.setHeader("content-type", "text/html");
  response.end("<!doctype html><title>First settings authority</title><textarea id=draft></textarea><button id=next>Next</button>");
});
const report = {
  revision, contentSha256: createHash("sha256").update(bundle).digest("hex"),
  evidence: "Synthetic production browser bundle with independent held runtime replies",
  cases: []
};
let browser;
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  for (const mode of ["late-current-settings", "superseded-settings"]) {
    const context = await browser.newContext({ permissions: [] });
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
        let storageChanged;
        window.lists = [];
        window.settings = [];
        window.deliveries = [];
        window.usage = [];
        window.insertions = [];
        window.copies = 0;
        window.chrome = {
          runtime: {
            sendMessage(message, reply) {
              if (message.type === "PROMPTS_LIST") window.lists.push(reply);
              else if (message.type === "SETTINGS_GET") window.settings.push(reply);
              else {
                if (message.type === "PROMPTS_RECORD_USAGE") window.usage.push(message.id);
                reply({ ok: true });
              }
            }
          },
          storage: { onChanged: { addListener(listener) { storageChanged = listener; } } }
        };
        window.replySettings = trigger => {
          window.deliveries.push(trigger);
          window.settings.shift()({
            ok: true, data: { schemaVersion: 1, trigger, insertionMode: "prefer-direct", disabledHosts: [] }
          });
        };
        window.replyList = ok => {
          window.deliveries.push(ok ? "list-matching" : "list-failed");
          window.lists.shift()({ ok, ...(ok ? { data: [prompt] } : { error: "SYNTHETIC LIST FAILURE" }) });
        };
        window.refresh = () => storageChanged({ "promptdeck.state": { oldValue: {}, newValue: {} } }, "local");
        const blockClipboard = () => { window.copies += 1; throw new Error("Owned fixture forbids clipboard I/O"); };
        Object.defineProperty(navigator, "clipboard", { value: { write: blockClipboard, writeText: blockClipboard } });
        document.execCommand = command => {
          if (command === "copy") blockClipboard();
          return false;
        };
        document.addEventListener("beforeinput", event => {
          if (event.data === body) window.insertions.push(event.target.id);
        });
        window.snapshot = () => {
          const field = document.getElementById("draft");
          const root = document.getElementById("promptdeck-root").shadowRoot;
          return {
            text: field.value, selection: [field.selectionStart, field.selectionEnd], focus: document.activeElement?.id,
            hidden: root.querySelector(".pd-root").hidden, title: root.querySelector(".pd-title").textContent,
            lists: window.lists.length, settings: window.settings.length, deliveries: [...window.deliveries],
            usage: [...window.usage], insertions: [...window.insertions], clipboard: window.copies
          };
        };
      });
      const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.addScriptTag({ content: bundle });
      await page.waitForFunction(() => window.lists.length === 1 && window.settings.length === 1);
      await page.evaluate(() => window.replyList(false));
      await settle();
      const failed = await page.evaluate(() => window.snapshot());
      if (mode === "superseded-settings") {
        await page.evaluate(() => window.refresh());
        await page.waitForFunction(() => window.lists.length === 1 && window.settings.length === 2);
      }
      await page.evaluate(() => window.replySettings("@@"));
      await settle();
      await page.locator("#draft").fill("@@alpha");
      await settle();
      const afterOld = await page.evaluate(() => window.snapshot());
      let boundary;
      if (mode === "superseded-settings") {
        await page.keyboard.press("Tab");
        await settle();
        boundary = await page.evaluate(() => window.snapshot());
        await page.evaluate(() => { window.replySettings("%%"); window.replyList(true); });
        await settle();
        await page.locator("#draft").fill("%%alpha");
      } else if (afterOld.lists && afterOld.settings) {
        await page.evaluate(() => { window.replySettings("@@"); window.replyList(true); });
      }
      await settle();
      const beforeEnter = await page.evaluate(() => window.snapshot());
      await page.keyboard.press("Enter");
      await settle();
      const after = await page.evaluate(() => window.snapshot());
      const checks = {
        firstListFailedWithSettingsOutstanding: failed.lists === 0 && failed.settings === 1 && failed.hidden,
        correctAuthority: mode === "late-current-settings"
          ? !afterOld.hidden && afterOld.lists === 1 && afterOld.settings === 1 && afterOld.usage.length === 0
          : afterOld.hidden && boundary.hidden && boundary.focus === "next" && boundary.text === "@@alpha" &&
            boundary.selection.join() === "7,7" && boundary.insertions.length === 0 && boundary.usage.length === 0,
        deliberateReadySelection: !beforeEnter.hidden && beforeEnter.title === "Alpha prompt" && beforeEnter.focus === "draft",
        singleInsertion: after.text === "BODY_alpha" && after.selection.join() === "10,10" &&
          after.focus === "draft" && after.usage.join() === "alpha" && after.insertions.join() === "draft" && after.clipboard === 0
      };
      report.cases.push({ mode, failed, afterOld, boundary, beforeEnter, after, checks, pass: Object.values(checks).every(Boolean) });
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
