import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { isDeepStrictEqual as equal } from "node:util";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { installGuards, verifyGuards } from "../manager-render-diagnosis-v1/observer.mjs";

const [sourceArgument, revision, output, expectedOptionsSha256] = process.argv.slice(2);
if (!sourceArgument || !revision || !output || !/^[a-f0-9]{64}$/.test(expectedOptionsSha256 || "")) {
  throw new Error("Usage: node run.mjs EXACT_SOURCE REVISION NEW_RECEIPT.json OPTIONS_SHA256");
}
try { await fs.access(output); throw new Error("Fixed comparison output already exists"); } catch (error) { if (error.code !== "ENOENT") throw error; }
const source = path.resolve(sourceArgument);
const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureBytes = await fs.readFile(path.join(here, "fixture.json"));
const fixture = JSON.parse(fixtureBytes);
const hash = value => createHash("sha256").update(value).digest("hex");
const html = await fs.readFile(path.join(source, "dist/src/options/index.html"), "utf8");
const optionsFile = html.match(/<script[^>]*src="([^"]+)"/)?.[1]?.replace(/^\//, "");
if (!optionsFile || hash(await fs.readFile(path.join(source, "dist", optionsFile))) !== expectedOptionsSha256) {
  throw new Error("Named manager options artifact does not match; no browser launched");
}
const digests = Object.fromEntries(await Promise.all([
  "dist/src/options/index.html", `dist/${optionsFile}`, "dist/background/index.js", "dist/manifest.json"
].map(async file => [file, hash(await fs.readFile(path.join(source, file)))])));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "pd-backup-settings-fixed-"));
const safetyKey = "promptdeck:last-pre-import-backup";
const backup = (prompts, settings, schemaVersion = 1) => ({ kind: "promptdeck.backup", schemaVersion, appVersion: "0.1.0", exportedAt: fixture.stamp, data: { prompts, ...(settings === undefined ? {} : { settings }) } });
const incoming = scenario => backup(fixture.incomingPrompts, scenario.omitSettings ? undefined : scenario.settings, scenario.schemaVersion ?? 1);
const canonicalPrompts = prompts => [...prompts].sort((left, right) => left.id.localeCompare(right.id));
const noticeGuidance = notices => notices.some(notice => /invalid|malformed|unsupported|not valid|cannot|can't|could not|unable|missing|not supported|unusable|incompatible/i.test(notice.text) && /settings|preferences|disabledHosts|theme|favoritePromptIdsByHost/i.test(notice.text) && /merge safely/i.test(notice.text));
const report = {
  kind: "synthetic frozen actual headless MV3 backup settings comparison", sourceRevision: revision, expectedOptionsSha256,
  digests, fixtureSha256: hash(fixtureBytes), runnerSha256: hash(await fs.readFile(fileURLToPath(import.meta.url))),
  guardSha256: hash(await fs.readFile(new URL("../manager-render-diagnosis-v1/observer.mjs", import.meta.url))),
  browserCases: [], cleanup: {}, controls: { headless: true, userProfile: false, osInput: false, osFocus: false, clipboardBackend: false }
};
let context;
let active;
const normalize = value => value.replaceAll(temporary, "${OWNED}").replaceAll(source, "${SOURCE}").replaceAll(here, "${SUITE}");
const save = async () => {
  report.passed = report.browserCases.filter(row => row.pass).length;
  report.total = fixture.cases.length;
  report.assertions = { passed: report.browserCases.reduce((sum, row) => sum + Object.values(row.checks).filter(Boolean).length, 0), total: report.browserCases.reduce((sum, row) => sum + Object.values(row.checks).length, 0) };
  await fs.writeFile(output, normalize(`${JSON.stringify(report, null, 2)}\n`));
};

try {
  context = await chromium.launchPersistentContext(path.join(temporary, "owned-profile"), {
    headless: true, executablePath: chromium.executablePath(), permissions: [], viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${path.join(source, "dist")}`, `--load-extension=${path.join(source, "dist")}`]
  });
  report.browserVersion = context.browser()?.version();
  await installGuards(context);
  await context.addInitScript(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.__importReceipts = [];
    window.__importPhase = "boot";
    window.__o64Notices = () => [...document.querySelectorAll('p,[role="alert"],[role="status"],[class*="overflow-wrap"]')]
      .filter(element => !element.closest("button,label,select,option") && element.getClientRects().length && getComputedStyle(element).visibility !== "hidden")
      .map(element => { const rect = element.getBoundingClientRect(); return { text: element.textContent.trim(), role: element.getAttribute("role"), rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, inViewport: rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth }; });
    chrome.runtime.sendMessage = (message, ...args) => {
      const entry = { phase: window.__importPhase, message: structuredClone(message) };
      window.__importReceipts.push(entry);
      if (typeof args.at(-1) === "function") {
        const callback = args.pop();
        return original(message, ...args, response => {
          entry.response = structuredClone(response);
          entry.lastError = chrome.runtime.lastError?.message;
          callback(response);
        });
      }
      return original(message, ...args).then(response => { entry.response = structuredClone(response); return response; });
    };
  });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker", { timeout: 10000 });
  const manager = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  for (const scenario of fixture.cases) {
    active = { ...scenario, errors: [], stage: "setup" };
    const record = active;
    report.activeBrowserCase = active;
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", error => record.errors.push(String(error)));
    await page.goto(manager);
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    active.guardPreflight = await verifyGuards(page);
    const runtime = async message => {
      const response = await page.evaluate(value => chrome.runtime.sendMessage(value), message);
      if (!response?.ok) throw new Error(JSON.stringify(response));
      return response.data;
    };
    await runtime({ type: "PROMPTS_REPLACE_ALL", prompts: fixture.beforePrompts });
    await runtime({ type: "SETTINGS_SAVE", settings: fixture.beforeSettings });
    await page.evaluate(async ({ key, value }) => chrome.storage.local.set({ [key]: value }), {
      key: safetyKey, value: JSON.stringify(backup(fixture.safetyPrompts, fixture.beforeSettings))
    });
    await page.waitForTimeout(300);
    const snapshot = async phase => page.evaluate(async ({ phase, key }) => {
      window.__importPhase = phase;
      const prompts = await chrome.runtime.sendMessage({ type: "PROMPTS_LIST" });
      const settings = await chrome.runtime.sendMessage({ type: "SETTINGS_GET" });
      const stored = await chrome.storage.local.get([key, "promptdeck.settings"]);
      const rawPrompts = await new Promise((resolve, reject) => {
        const request = indexedDB.open("PromptDeckDB");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const read = database.transaction("prompts", "readonly").objectStore("prompts").getAll();
          read.onsuccess = () => { database.close(); resolve(read.result); };
          read.onerror = () => { database.close(); reject(read.error); };
        };
      });
      return {
        prompts, settings, stored, rawPrompts,
        safetyData: stored[key] ? JSON.parse(stored[key]).data : null,
        text: document.body.innerText, dialogOpen: Boolean(document.querySelector("dialog[open]")),
        notices: window.__o64Notices(),
        strategies: [...document.querySelectorAll("dialog button")].filter(button => button.querySelector("strong"))
          .map(button => ({ title: button.querySelector("strong").textContent, disabled: button.disabled, selected: button.classList.contains("ring-4") || button.getAttribute("aria-pressed") === "true" })),
        receipts: structuredClone(window.__importReceipts), guardsIntact: window.__pd062Guard.intact(), clipboardCalls: [...window.__pd062Guard.calls]
      };
    }, { phase, key: safetyKey });
    active.before = await snapshot("before");
    active.backup = incoming(scenario);
    active.stage = "preview";
    await page.evaluate(raw => {
      window.__importPhase = "preview";
      const input = document.querySelector('input[type="file"]');
      const transfer = new DataTransfer();
      transfer.items.add(new File([JSON.stringify(raw)], "synthetic-preferences.json", { type: "application/json" }));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, active.backup);
    await page.waitForFunction(() => document.querySelector("dialog[open]") || /damaged|invalid|not supported|could not|missing|failed/i.test(document.body.innerText));
    active.preview = await snapshot("preview-observed");
    if (active.preview.dialogOpen) {
      active.selectionAttempt = await page.evaluate(mode => {
        window.__importPhase = "mode-choice";
        const labels = { replace: "Replace all local data", "merge-update": "Merge and update", "merge-safe": "Merge safely" };
        const button = [...document.querySelectorAll("dialog button")].find(button => button.textContent.includes(labels[mode]));
        if (!button) throw new Error("Requested import mode is unavailable");
        const receipt = { requestedMode: mode, title: labels[mode], disabled: button.disabled };
        button.click();
        return receipt;
      }, scenario.mode);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (scenario.mode === "replace" && !active.selectionAttempt.disabled && await page.locator('dialog input[placeholder="REPLACE"]').count()) {
        await page.evaluate(() => {
          const input = document.querySelector('dialog input[placeholder="REPLACE"]');
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "REPLACE");
          input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "REPLACE" }));
        });
      }
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      active.selectedMode = await snapshot("selected-mode");
      active.applyState = await page.evaluate(() => {
        const button = [...document.querySelectorAll("dialog button")].find(button => button.textContent.trim() === "Apply import");
        return { present: Boolean(button), disabled: button?.disabled ?? true };
      });
      if (!active.selectionAttempt.disabled && active.applyState.present && !active.applyState.disabled) {
        active.stage = "apply";
        await page.evaluate(() => {
          window.__importPhase = "apply";
          [...document.querySelectorAll("dialog button")].find(button => button.textContent.trim() === "Apply import").click();
        });
        await page.waitForFunction(() => {
          const text = document.body.innerText;
          const notice = window.__o64Notices().map(item => item.text).join("\n");
          return (!document.querySelector("dialog[open]") && /Import complete:|Prompts were imported|import outcome could not/i.test(text)) ||
            (/invalid|malformed|unsupported|not valid|cannot|can't|could not|unable|missing|not supported|unusable|incompatible/i.test(notice) && /merge safely/i.test(notice));
        });
        await page.waitForTimeout(200);
      }
    }
    active.after = await snapshot("after");
    if (!active.after.guardsIntact || active.after.clipboardCalls.length) throw new Error("Owned clipboard guard failed or a clipboard route was attempted");
    const before = active.before;
    const after = active.after;
    const recent = after.receipts.slice(before.receipts.length);
    const acknowledgedWrites = recent.filter(entry => ["PROMPTS_REPLACE_ALL", "SETTINGS_SAVE"].includes(entry.message.type) && entry.response?.ok);
    const noticeSets = [...active.preview.notices, ...(active.selectedMode?.notices || []), ...after.notices];
    if (scenario.outcome === "reject") {
      active.checks = {
        exactPrompts: equal(after.prompts, before.prompts),
        exactRawHistory: equal(after.rawPrompts, before.rawPrompts),
        exactSettings: equal(after.settings, before.settings) && equal(after.stored["promptdeck.settings"], before.stored["promptdeck.settings"]),
        exactSafetyCopy: after.stored[safetyKey] === before.stored[safetyKey],
        noAcknowledgedWrites: acknowledgedWrites.length === 0,
        recoveryGuidance: noticeGuidance(noticeSets),
        noSuccessReceipt: !/Import complete:|Prompts were imported/i.test(after.text)
      };
    } else {
      const expectedPrompts = scenario.mode === "replace" ? fixture.incomingPrompts : [...fixture.beforePrompts, ...fixture.incomingPrompts];
      active.checks = {
        recoveryModeAvailable: active.preview.dialogOpen && active.selectionAttempt && !active.selectionAttempt.disabled,
        exactPromptsAndHistory: equal(canonicalPrompts(after.prompts.data), canonicalPrompts(expectedPrompts)),
        exactVersions: expectedPrompts.every(prompt => equal(after.rawPrompts.find(saved => saved.id === prompt.id)?.versions, prompt.versions)),
        exactSettings: equal(after.settings.data, scenario.expectedSettings) && equal(after.stored["promptdeck.settings"], scenario.expectedSettings),
        exactSafetyData: equal(after.safetyData, { prompts: before.prompts.data, settings: before.settings.data }),
        safetyCopyUpdated: after.stored[safetyKey] !== before.stored[safetyKey],
        successReceipt: /Import complete:/.test(after.text) && !/Prompts were imported/i.test(after.text),
        telemetryOff: after.settings.data.telemetryEnabled === false
      };
    }
    active.checks.noticePrivacy = !scenario.canary || noticeSets.every(notice => !notice.text.includes(scenario.canary));
    active.checks.guards = after.guardsIntact && after.clipboardCalls.length === 0;
    active.checks.noPageErrors = active.errors.length === 0;
    active.pass = Object.values(active.checks).every(Boolean);
    active.stage = "observed";
    await page.close();
    report.browserCases.push(active);
    report.activeBrowserCase = undefined;
    active = undefined;
    await save();
  }
  await context.close();
  context = undefined;
  report.cleanup.browserClosed = true;

} catch (error) {
  report.observerFailure = normalize(String(error));
  if (active) active.failure = normalize(String(error));
} finally {
  try { await context?.close(); report.cleanup.browserClosed = true; }
  catch (error) { report.cleanup.browserError = normalize(String(error)); }
  await fs.rm(temporary, { recursive: true, force: true });
  report.cleanup.ownedTemporaryRemoved = true;
  await save();
}
console.log(JSON.stringify({ passed: report.browserCases.filter(row => row.pass).length, total: fixture.cases.length, observerFailure: report.observerFailure || null, results: report.browserCases.map(row => ({ id: row.id, checks: row.checks })) }, null, 2));
