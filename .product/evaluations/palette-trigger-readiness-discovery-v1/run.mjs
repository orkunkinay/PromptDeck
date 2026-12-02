import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const [sourceDirectory, revision, output] = process.argv.slice(2);
if (!sourceDirectory || !revision || !output) throw new Error("Usage: node run.mjs SOURCE_DIST REVISION OUTPUT.json");
const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(sourceDirectory, "content/index.js"), "utf8");
const hash = value => createHash("sha256").update(value).digest("hex");
const contentSha256 = hash(source);
if (contentSha256 !== "afb4d0180b74028153fb587f825ce1e19ad1e1fc2515e69da7b5ef30ffa0fd18") {
  throw new Error("The named accepted production content digest does not match. No browser was launched.");
}
const scenariosBytes = await readFile(path.join(here, "scenarios.json"));
const scenarios = JSON.parse(scenariosBytes);
const server = createServer((_request, response) => {
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end('<!doctype html><title>Owned trigger readiness fixture</title><label>Host draft<textarea id="draft"></textarea></label>');
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const results = [];
let browser;
let observerFailure;

async function saveReport(incomplete) {
  const report = {
    revision, contentSha256, runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))),
    scenariosSha256: hash(scenariosBytes), incomplete, observerFailure,
    evidenceType: "synthetic production content on a loopback page, callback runtime, independent held settings, DOM input and key events; no durable storage",
    controls: { headless: true, permissions: [], persistentProfile: false, operatingSystemInput: false, operatingSystemFocus: false, clipboardBackend: false },
    browser: browser?.version(), results
  };
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
}

try {
  browser = await chromium.launch({ headless: true });
  for (const scenario of scenarios) {
    const context = await browser.newContext({ permissions: [], viewport: { width: 900, height: 700 } });
    await context.route("**/*", route => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on("pageerror", error => errors.push(String(error)));
      await page.goto(`${origin}/`);
      await page.evaluate(settings => {
        const date = "2026-01-01T00:00:00.000Z";
        const body = "BIRCH-EXACT Ω\nUse the saved instructions.";
        window.fixture = {
          id: "trigger-birch", command: "/birch", title: "Synthetic Birch", aliases: [], tags: [], description: "",
          body, defaultVersionId: "v1", versions: [{ id: "v1", promptId: "trigger-birch", label: "Original", content: body, createdAt: date, createdBy: "local user", isDefault: true }],
          variables: {}, variants: [], createdAt: date, updatedAt: date, usageCount: 0
        };
        window.settings = {
          schemaVersion: 1, theme: "light", trigger: settings.storedTrigger, insertionMode: "prefer-direct",
          disabledHosts: settings.disabledHost ? [location.hostname] : [], favoritePromptIdsByHost: {},
          rememberVariableValues: true, telemetryEnabled: false
        };
        window.messages = [];
        window.heldLists = [];
        window.heldSettings = [];
        window.deliveries = [];
        window.clipboardCalls = [];
        const rejectClipboard = method => async () => {
          window.clipboardCalls.push(method);
          throw new Error("Owned fixture blocks the clipboard backend");
        };
        window.ownedClipboard = Object.freeze(Object.fromEntries(["read", "readText", "write", "writeText"].map(method => [method, rejectClipboard(method)])));
        Object.defineProperty(navigator, "clipboard", { configurable: false, value: window.ownedClipboard });
        const originalExec = document.execCommand.bind(document);
        window.ownedExec = (command, ...args) => {
          if (["copy", "cut"].includes(String(command).trim().toLowerCase())) {
            window.clipboardCalls.push(`execCommand:${command}`);
            return false;
          }
          return originalExec(command, ...args);
        };
        document.execCommand = window.ownedExec;
        window.chrome = {
          runtime: {
            lastError: undefined, onMessage: { addListener() {}, removeListener() {} },
            sendMessage(message, callback) {
              window.messages.push(structuredClone(message));
              if (message.type === "PROMPTS_LIST") window.heldLists.push(callback);
              else if (message.type === "SETTINGS_GET") window.heldSettings.push(callback);
              else callback({ ok: true });
            }
          },
          storage: { onChanged: { addListener() {}, removeListener() {} } }
        };
        window.typeOwnedDraft = command => {
          const field = document.getElementById("draft");
          field.focus({ preventScroll: true });
          field.value = `BEFORE\n${command}\nAFTER`;
          const caret = field.value.indexOf("\nAFTER");
          field.setSelectionRange(caret, caret);
          field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: command }));
        };
        window.pressOwnedEnter = () => {
          const event = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true });
          document.getElementById("draft").dispatchEvent(event);
          return { defaultPrevented: event.defaultPrevented, trusted: event.isTrusted };
        };
        window.replyOwned = kind => {
          const queue = kind === "list" ? window.heldLists : window.heldSettings;
          const callback = queue.shift();
          if (!callback) throw new Error(`Missing held ${kind} callback`);
          const data = kind === "list" ? [window.fixture] : window.settings;
          window.deliveries.push({ kind, data: structuredClone(data) });
          callback({ ok: true, data: structuredClone(data) });
        };
      }, scenario);
      const guardPreflight = await page.evaluate(async () => {
        const rejected = [];
        for (const method of ["read", "readText", "write", "writeText"]) {
          try { await navigator.clipboard[method]("SYNTHETIC GUARD CHECK"); } catch { rejected.push(method); }
        }
        const results = [document.execCommand("copy"), document.execCommand("cut")];
        const observed = [...window.clipboardCalls];
        const identities = navigator.clipboard === window.ownedClipboard && document.execCommand === window.ownedExec;
        window.clipboardCalls = [];
        return { identities, rejected, results, observed };
      });
      if (!guardPreflight.identities || guardPreflight.rejected.length !== 4 || guardPreflight.results.some(Boolean) || guardPreflight.observed.length !== 6) {
        throw new Error("Clipboard guard preflight failed; no production content may run");
      }
      await page.addScriptTag({ content: source });
      await page.waitForFunction(() => window.heldLists.length === 1 && window.heldSettings.length === 1);
      const observations = [];
      const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const snapshot = async label => {
        await settle();
        const observed = await page.evaluate(() => {
          const field = document.getElementById("draft");
          const shadow = document.getElementById("promptdeck-root").shadowRoot;
          const root = shadow.querySelector(".pd-root");
          return {
            value: field.value, selection: [field.selectionStart, field.selectionEnd], domFocus: document.activeElement.id,
            rootHidden: root.hidden, visible: !root.hidden && root.getClientRects().length > 0,
            paletteText: root.hidden ? "" : root.innerText,
            pending: { list: window.heldLists.length, settings: window.heldSettings.length },
            deliveries: structuredClone(window.deliveries), messages: structuredClone(window.messages),
            usageMessages: window.messages.filter(message => message.type === "PROMPTS_RECORD_USAGE"),
            clipboardCalls: [...window.clipboardCalls], guardsIntact: navigator.clipboard === window.ownedClipboard && document.execCommand === window.ownedExec
          };
        });
        observations.push({ label, observed });
        if (!observed.guardsIntact || observed.clipboardCalls.length) throw new Error("Guard changed or clipboard route attempted; discovery stops");
        return observed;
      };
      await page.evaluate(() => window.typeOwnedDraft(";;birch"));
      await snapshot("startup-command-both-replies-held");
      await page.evaluate(() => window.replyOwned("list"));
      await snapshot("matching-list-delivered-settings-still-held");
      let enter;
      if (scenario.enterBeforeSettings) {
        enter = await page.evaluate(() => window.pressOwnedEnter());
        await snapshot("enter-pending-before-settings");
      }
      await page.evaluate(() => window.replyOwned("settings"));
      await snapshot("saved-settings-delivered");
      if (scenario.inputAfterSettings) {
        await page.evaluate(command => window.typeOwnedDraft(command), scenario.inputAfterSettings);
        await snapshot("deliberate-command-after-saved-settings");
      }
      if (!scenario.enterBeforeSettings) enter = await page.evaluate(() => window.pressOwnedEnter());
      const final = await snapshot("after-enter-and-settings");
      results.push({
        id: scenario.id, scenario, guardPreflight, enter, observations, errors,
        discovery: {
          exactInsertedBody: final.value === "BEFORE\nBIRCH-EXACT Ω\nUse the saved instructions.\nAFTER",
          oldCommandPreserved: final.value === "BEFORE\n;;birch\nAFTER",
          usageCount: final.usageMessages.length,
          finalPaletteVisible: final.visible
        }
      });
      await saveReport(true);
    } finally {
      await context.close();
    }
  }
  await saveReport(false);
  console.log(JSON.stringify(results.map(result => ({ id: result.id, discovery: result.discovery, errors: result.errors })), null, 2));
} catch (error) {
  observerFailure = String(error).replaceAll(here, "${SUITE}").replaceAll(path.resolve(sourceDirectory), "${SOURCE}");
  await saveReport(true);
  throw error;
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
