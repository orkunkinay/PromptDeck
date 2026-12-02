import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { installGuards, verifyGuards } from "../manager-render-diagnosis-v1/observer.mjs";

const [sourceArgument, output] = process.argv.slice(2);
if (!sourceArgument || !output) throw new Error("Usage: node run.mjs ACCEPTED_SOURCE NEW_RECEIPT.json");
try { await fs.access(output); throw new Error("Discovery output already exists"); } catch (error) { if (error.code !== "ENOENT") throw error; }
const source = path.resolve(sourceArgument);
const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureBytes = await fs.readFile(path.join(here, "fixture.json"));
const fixture = JSON.parse(fixtureBytes);
const hash = value => createHash("sha256").update(value).digest("hex");
const digests = {
  "bin/promptdeck.mjs": "c45b4fe3a6bb42fdfbcdd29a6893590de891a051ec00119b428380d0b024c392",
  "dist/content/index.js": "727697638a7f676e30e9e7f7eb930b39d606557b9b6256ba994fcd3176ca808a",
  "dist/src/options/index.html": "97c1e2083205178f8fa8aeb028bc11bdc0f4e65b87c05a9bdec9f0c8df749ed0",
  "dist/assets/options-CORwLQCv.js": "4f36dc3489187ef8652c2f20d19fb70c0045007d653e562fcf5f98507ef24a72"
};
for (const [file, digest] of Object.entries(digests)) {
  if (hash(await fs.readFile(path.join(source, file))) !== digest) throw new Error(`Accepted artifact mismatch: ${file}`);
}
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "pd-backup-settings-discovery-"));
const safetyKey = "promptdeck:last-pre-import-backup";
const backup = (prompts, settings) => ({ kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", exportedAt: fixture.stamp, data: { prompts, settings } });
const incoming = scenario => backup(fixture.incomingPrompts, scenario.malformed
  ? { ...fixture.validIncomingSettings, disabledHosts: "SYNTHETIC INVALID NON-ARRAY" }
  : fixture.validIncomingSettings);
const report = {
  kind: "synthetic actual unpacked extension and packaged CLI discovery", sourceRevision: "0b1cd03fb6bacf7c6b50772107e3e1b598e3f90f",
  digests, fixtureSha256: hash(fixtureBytes), runnerSha256: hash(await fs.readFile(fileURLToPath(import.meta.url))),
  browserCases: [], cliCases: [], cleanup: {}, controls: { headless: true, userProfile: false, osInput: false, osFocus: false, clipboardBackend: false }
};
let context;
let active;
const normalize = value => value.replaceAll(temporary, "${OWNED}").replaceAll(source, "${SOURCE}").replaceAll(here, "${SUITE}");
const save = async () => fs.writeFile(output, normalize(`${JSON.stringify(report, null, 2)}\n`));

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
      await page.evaluate(mode => {
        const labels = { replace: "Replace all local data", "merge-update": "Merge and update", "merge-safe": "Merge safely" };
        [...document.querySelectorAll("dialog button")].find(button => button.textContent.includes(labels[mode])).click();
      }, scenario.mode);
      if (scenario.mode === "replace") {
        await page.evaluate(() => {
          const input = document.querySelector('dialog input[placeholder="REPLACE"]');
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, "REPLACE");
          input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "REPLACE" }));
        });
      }
      await page.waitForFunction(() => [...document.querySelectorAll("dialog button")].some(button => button.textContent.trim() === "Apply import" && !button.disabled));
      active.stage = "apply";
      await page.evaluate(() => {
        window.__importPhase = "apply";
        [...document.querySelectorAll("dialog button")].find(button => button.textContent.trim() === "Apply import").click();
      });
      await page.waitForFunction(() => !document.querySelector("dialog[open]") && /Import complete:|Prompts were imported|import outcome could not/i.test(document.body.innerText));
      await page.waitForTimeout(200);
    }
    active.after = await snapshot("after");
    if (!active.after.guardsIntact || active.after.clipboardCalls.length) throw new Error("Owned clipboard guard failed or a clipboard route was attempted");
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

  for (const scenario of fixture.cases) {
    const own = path.join(temporary, `cli-${scenario.id}`);
    await fs.mkdir(own);
    await fs.mkdir(path.join(own, "empty-path"));
    const library = path.join(own, "library.json");
    const file = path.join(own, "backup.json");
    const before = { kind: "promptdeck.library", schemaVersion: 1, updatedAt: fixture.stamp, prompts: fixture.beforePrompts, settings: fixture.beforeSettings };
    const beforeBytes = `${JSON.stringify(before, null, 2)}\n`;
    await fs.writeFile(library, beforeBytes);
    await fs.writeFile(file, JSON.stringify(incoming(scenario)));
    const env = { PATH: path.join(own, "empty-path"), PROMPTDECK_LIBRARY: library, LANG: "C.UTF-8", TMPDIR: own };
    const args = ["import", file, "--mode", scenario.mode];
    const imported = spawnSync(process.execPath, [path.join(source, "bin/promptdeck.mjs"), ...args], { cwd: own, env, input: "", encoding: "utf8", timeout: 10000 });
    const afterBytes = await fs.readFile(library, "utf8");
    const printed = spawnSync(process.execPath, [path.join(source, "bin/promptdeck.mjs"), "print", "/incoming-owner", "--exact"], { cwd: own, env, input: "", encoding: "utf8", timeout: 10000 });
    report.cliCases.push({
      ...scenario, args, beforeBytes, afterBytes,
      receipt: { status: imported.status, stdout: imported.stdout, stderr: imported.stderr, error: imported.error?.message },
      exactPrint: { status: printed.status, stdout: printed.stdout, stderr: printed.stderr, error: printed.error?.message }
    });
    await save();
  }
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
console.log(JSON.stringify({ browserCases: report.browserCases.length, cliCases: report.cliCases.length, observerFailure: report.observerFailure || null }));
