import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { installGuards, verifyGuards } from "../../manager-render-diagnosis-v1/observer.mjs";

const [source, revision, output] = process.argv.slice(2);
if (!output) throw Error("SOURCE REVISION OUTPUT are required");
const dist = resolve(source, "dist");
const html = await readFile(resolve(dist, "src/options/index.html"), "utf8");
const asset = html.match(/src="\/([^\"]+\.js)"/)?.[1];
if (!asset) throw Error("Missing production options asset");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const report = {
  revision, asset, assetSha256: sha(await readFile(resolve(dist, asset))),
  runnerSha256: sha(await readFile(new URL(import.meta.url))),
  evidenceType: "synthetic actual MV3 Workspace settings failure, viewport and recovery",
  results: []
};
const temporary = await mkdtemp(resolve(tmpdir(), "pd-settings-alert-"));
let context;
try {
  context = await chromium.launchPersistentContext(resolve(temporary, "profile"), {
    executablePath: chromium.executablePath(), headless: true, permissions: [],
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
  });
  report.browser = context.browser()?.version();
  await installGuards(context);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker", { timeout: 10000 });
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;

  for (const viewport of [{ width: 1280, height: 900 }, { width: 640, height: 600 }]) {
    const result = { viewport, pageErrors: [] };
    report.results.push(result);
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", error => result.pageErrors.push(String(error)));
    await page.setViewportSize(viewport);
    await page.goto(url);
    result.clipboardPreflight = await verifyGuards(page);
    const field = page.getByRole("textbox", { name: "PromptDeck trigger", exact: true });
    if (!await field.isVisible()) await page.getByRole("button", { name: "Workspace & backups", exact: true }).click();
    await field.waitFor();
    const actualTrigger = () => page.evaluate(async () => (await chrome.runtime.sendMessage({ type: "SETTINGS_GET" })).data.trigger);
    const before = await actualTrigger();
    await page.waitForFunction(trigger => document.querySelector('[aria-label="PromptDeck trigger"]').value === trigger, before);
    await page.evaluate(() => {
      const original = chrome.runtime.sendMessage.bind(chrome.runtime);
      window.__settingsAlertAttempt = { rejected: false };
      chrome.runtime.sendMessage = (message, ...args) => {
        if (message.type !== "SETTINGS_SAVE" || window.__settingsAlertAttempt.rejected) return original(message, ...args);
        window.__settingsAlertAttempt.rejected = true;
        const failure = { ok: false, error: "Owned diagnostic simulates a save rejected before dispatch" };
        const callback = args.at(-1);
        if (typeof callback === "function") return void setTimeout(() => callback(failure), 0);
        return Promise.resolve(failure);
      };
    });
    await field.click();
    result.fieldBefore = await field.evaluate(input => {
      const { left, top, right, bottom, width, height } = input.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      return {
        left, top, right, bottom, width, height,
        whollyVisible: top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth,
        frontmost: input === hit, focused: input === document.activeElement
      };
    });
    await field.fill("@!");
    await page.waitForFunction(() => window.__settingsAlertAttempt.rejected);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    result.afterFailure = await page.evaluate(() => {
      const input = document.querySelector('[aria-label="PromptDeck trigger"]');
      const card = input.closest("section");
      const alert = card.querySelector('[role="alert"]');
      let geometry = null;
      if (alert) {
        const { left, top, right, bottom, width, height } = alert.getBoundingClientRect();
        const hit = document.elementFromPoint(left + width / 2, top + height / 2);
        geometry = { left, top, right, bottom, width, height, fullyInViewport: top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth, frontmost: alert.contains(hit), wrapsInside: alert.scrollWidth <= alert.clientWidth };
      }
      return {
        value: input.value, focusRetained: document.activeElement === input,
        workspace: card.querySelector("h2")?.textContent, alert: alert?.textContent, geometry,
        visibleFailureLines: document.body.innerText.split("\n").filter(line => /settings.+sav|edit.+retry/i.test(line))
      };
    });
    const workspace = page.locator("section").filter({ has: page.getByRole("heading", { name: "Workspace", exact: true }) });
    const workspaceAlerts = workspace.getByRole("alert");
    result.afterFailure.accessibleAlerts = await workspaceAlerts.count();
    if (result.afterFailure.accessibleAlerts === 1) result.afterFailure.ax = await workspaceAlerts.ariaSnapshot();
    result.beforeSaved = before;
    result.failedSaved = await actualTrigger();
    const retry = before === "::" ? "!" : "::";
    await field.fill(retry);
    await page.waitForFunction(async trigger => (await chrome.runtime.sendMessage({ type: "SETTINGS_GET" })).data.trigger === trigger, retry);
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    result.recovery = { value: await field.inputValue(), saved: await actualTrigger(), remainingWorkspaceAlerts: await workspaceAlerts.count() };
    result.clipboard = await page.evaluate(() => ({ intact: window.__pd062Guard.intact(), calls: window.__pd062Guard.calls }));
    result.checks = {
      exactFailedDraft: result.afterFailure.value === "@!" && result.failedSaved === before,
      noFocusSteal: result.fieldBefore.focused && result.afterFailure.focusRetained,
      validVisibleStart: result.fieldBefore.whollyVisible && result.fieldBefore.frontmost,
      visibleAlert: Boolean(result.afterFailure.geometry?.fullyInViewport &&
        result.afterFailure.geometry.frontmost && result.afterFailure.geometry.wrapsInside),
      workspaceAlert: result.afterFailure.workspace === "Workspace" && result.afterFailure.accessibleAlerts === 1 && /^- alert/.test(result.afterFailure.ax ?? ""),
      actionable: /edit.*retry/i.test(result.afterFailure.alert ?? ""),
      noDuplicateFailure: result.afterFailure.visibleFailureLines.length === 1,
      confirmedRetryAndClear: result.recovery.value === retry && result.recovery.saved === retry && result.recovery.remainingWorkspaceAlerts === 0,
      protectedHarness: result.clipboard.intact && result.clipboard.calls.length === 0 && result.pageErrors.length === 0
    };
    result.passed = Object.values(result.checks).every(Boolean);
    await page.close();
  }
} catch (error) {
  report.observerFailure = String(error.stack ?? error);
} finally {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
  report.cleanup = { browserClosed: true, ownedProfileRemoved: true };
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
}
console.log(JSON.stringify(report, null, 2));
