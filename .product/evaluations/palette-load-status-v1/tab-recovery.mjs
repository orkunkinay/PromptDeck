import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "playwright-core";

const [dist, revision, output] = process.argv.slice(2);
if (!dist || !revision || !output) throw new Error("Usage: tab-recovery.mjs DIST REVISION OUTPUT");
const bundle = await readFile(join(dist, "content/index.js"), "utf8");
const profile = await mkdtemp(join(tmpdir(), "pd-palette-retry-tab-"));
const server = createServer((_request, response) => {
  response.setHeader("content-type", "text/html");
  response.end("<!doctype html><title>Keyboard recovery</title><textarea id=draft></textarea><button id=next>Next</button>");
});
const report = {
  revision, contentSha256: createHash("sha256").update(bundle).digest("hex"),
  evidence: "Synthetic production bundle with held callback replies in isolated headless Chromium",
  cases: []
};
let context;
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath() });
  for (const mode of ["failed-tab", "retry-held-tab", "initial-held-tab"]) {
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(() => {
      const body = "BODY_STATUS";
      const prompt = {
        id: "alpha", title: "Alpha prompt", command: "/alpha", aliases: [], tags: [], description: "",
        body, defaultVersionId: "v1", versions: [{ id: "v1", content: body, isDefault: true }],
        variants: [], variables: {}, createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z", usageCount: 0
      };
      const settings = { schemaVersion: 1, trigger: ";;", insertionMode: "prefer-direct", disabledHosts: [] };
      window.held = [];
      window.loads = 0;
      window.usage = [];
      window.insertions = [];
      window.copies = 0;
      window.reply = ok => window.held.shift()({
        ok, ...(ok ? { data: [prompt] } : { error: "SYNTHETIC_TRANSPORT_FAILURE" })
      });
      window.chrome = {
        runtime: {
          sendMessage(message, reply) {
            if (message.type === "PROMPTS_LIST") {
              window.loads += 1;
              window.held.push(reply);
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
        const field = document.getElementById("draft");
        const root = document.getElementById("promptdeck-root").shadowRoot;
        return {
          text: field.value, selection: [field.selectionStart, field.selectionEnd], focus: document.activeElement?.id,
          hidden: root.querySelector(".pd-root").hidden, hint: root.querySelector(".pd-hint").textContent,
          loads: window.loads, held: window.held.length, usage: [...window.usage],
          insertions: [...window.insertions], copies: window.copies
        };
      };
    });
    await page.addScriptTag({ content: bundle });
    await page.waitForFunction(() => window.held.length === 1);
    await page.locator("#draft").pressSequentially(";;alpha");
    await page.locator(".pd-root").waitFor({ state: "visible" });
    const initial = await page.evaluate(() => window.snapshot());
    if (mode !== "initial-held-tab") await page.evaluate(() => window.reply(false));
    if (mode === "retry-held-tab") {
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => window.held.length === 1);
    }
    const before = await page.evaluate(() => window.snapshot());
    await page.keyboard.press("Tab");
    const tab = await page.evaluate(() => window.snapshot());
    if (tab.held) await page.evaluate(() => window.reply(true));
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => window.snapshot());
    const expectedLoads = mode === "retry-held-tab" ? 2 : 1;
    const result = ({ hint: _hint, ...state }) => state;
    const expected = mode === "initial-held-tab" ? {
      text: "BODY_STATUS", selection: [11, 11], focus: "draft", hidden: true,
      held: 0, loads: expectedLoads, usage: ["alpha"], insertions: ["draft"], copies: 0
    } : {
      text: initial.text, selection: initial.selection, focus: "next", hidden: true,
      held: 0, loads: expectedLoads, usage: [], insertions: [], copies: 0
    };
    const pass = isDeepStrictEqual(result(after), expected) &&
      tab.focus === (mode === "initial-held-tab" ? "draft" : "next");
    report.cases.push({ mode, initial, before, tab, after, expected, pass });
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
