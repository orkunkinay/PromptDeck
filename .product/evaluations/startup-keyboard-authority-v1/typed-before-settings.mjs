import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [dist, revision, output] = process.argv.slice(2);
if (!dist || !revision || !output) throw new Error("Usage: typed-before-settings.mjs DIST REVISION OUTPUT");
const bundle = await readFile(join(dist, "content/index.js"), "utf8");
const server = createServer((_request, response) => {
  response.setHeader("content-type", "text/html");
  response.end("<!doctype html><title>Early typing</title><textarea id=draft></textarea><button id=next>Next</button>");
});
const report = {
  revision, contentSha256: createHash("sha256").update(bundle).digest("hex"),
  evidence: "Synthetic production browser bundle in explicit headless Chromium, trusted page keyboard events and held runtime replies",
  cases: []
};
const cases = [
  { id: "default-typed", trigger: ";;", offer: true },
  { id: "custom-typed", trigger: "@@", offer: true },
  { id: "enter-already-used", trigger: ";;", key: "Enter" },
  { id: "tab-already-used", trigger: ";;", key: "Tab" },
  { id: "focus-left-and-returned", trigger: ";;", move: true }
];
let browser;
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
  for (const scenario of cases) {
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
        window.lists = [];
        window.settings = [];
        window.usage = [];
        window.insertions = [];
        window.hostInputs = [];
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
          }
        };
        window.replySettings = trigger => window.settings.shift()({
          ok: true, data: { schemaVersion: 1, trigger, insertionMode: "prefer-direct", disabledHosts: [] }
        });
        window.replyList = () => window.lists.shift()({ ok: true, data: [prompt] });
        const deny = () => { window.copies += 1; throw new Error("Owned fixture forbids clipboard I/O"); };
        Object.defineProperty(navigator, "clipboard", { value: { write: deny, writeText: deny } });
        document.execCommand = command => {
          if (command === "copy") deny();
          return false;
        };
        document.addEventListener("beforeinput", event => {
          if (event.data === body) window.insertions.push(event.target.id);
        });
        document.addEventListener("input", event => {
          window.hostInputs.push({ type: event.inputType, trusted: event.isTrusted });
        });
        window.snapshot = () => {
          const field = document.getElementById("draft");
          const root = document.getElementById("promptdeck-root").shadowRoot;
          return {
            text: field.value, selection: [field.selectionStart, field.selectionEnd], focus: document.activeElement?.id,
            hidden: root.querySelector(".pd-root").hidden, title: root.querySelector(".pd-title").textContent,
            usage: [...window.usage], insertions: [...window.insertions], hostInputs: [...window.hostInputs], clipboard: window.copies
          };
        };
      });
      const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.addScriptTag({ content: bundle });
      await page.waitForFunction(() => window.lists.length === 1 && window.settings.length === 1);
      const command = scenario.trigger + "alpha";
      await page.locator("#draft").focus();
      await page.keyboard.type(command);
      const typed = await page.evaluate(() => window.snapshot());
      if (scenario.key) await page.keyboard.press(scenario.key);
      if (scenario.move) {
        await page.locator("#next").focus();
        await page.locator("#draft").focus();
      }
      const before = await page.evaluate(() => window.snapshot());
      await page.evaluate(trigger => window.replySettings(trigger), scenario.trigger);
      await settle();
      const confirmed = await page.evaluate(() => window.snapshot());
      await page.evaluate(() => window.replyList());
      await settle();
      const ready = await page.evaluate(() => window.snapshot());
      if (scenario.offer) await page.keyboard.press("Enter");
      await settle();
      const after = await page.evaluate(() => window.snapshot());
      const noEffects = state => state.usage.length === 0 && state.insertions.length === 0 && state.clipboard === 0;
      const expectedText = scenario.key === "Enter" ? command + "\n" : command;
      const expectedFocus = scenario.key === "Tab" ? "next" : "draft";
      const hostExact = state => state.text === expectedText && state.focus === expectedFocus &&
        state.selection.join() === [expectedText.length, expectedText.length].join();
      const checks = {
        noProvisionalPalette: typed.hidden && typed.text === command && typed.hostInputs.some(event => event.trusted && event.type === "insertText"),
        nativeActionBeforeConfirmation: hostExact(before) && noEffects(before),
        noAutomaticEffects: hostExact(confirmed) && hostExact(ready) && noEffects(confirmed) && noEffects(ready),
        offerBelongsToRetainedEditor: scenario.offer ? !confirmed.hidden && !ready.hidden && ready.title === "Alpha prompt" : confirmed.hidden && ready.hidden,
        finalExact: scenario.offer
          ? after.text === "BODY_alpha" && after.selection.join() === "10,10" && after.focus === "draft" &&
            after.usage.join() === "alpha" && after.insertions.join() === "draft" && after.clipboard === 0
          : hostExact(after) && after.hidden && noEffects(after)
      };
      report.cases.push({ scenario, typed, before, confirmed, ready, after, checks, pass: Object.values(checks).every(Boolean) });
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
