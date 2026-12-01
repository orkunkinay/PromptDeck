import { chromium } from "playwright-core";
import { mkdtemp, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
const [sourceArg, revision, output = "/tmp/pd-o35-discovery.json"] = process.argv.slice(2);
if (!sourceArg || !revision) throw Error("Usage: node run.mjs <dist> <revision> [output-json]");
const source = resolve(sourceArg);
const directory = await mkdtemp(resolve(tmpdir(), "pd-o35-artifacts-")), profile = await mkdtemp(resolve(tmpdir(), "pd-o35-profile-"));
let context;
const report = { evidenceType: "synthetic-actual-manager-UI", source, revision, directory };
try {
  let prompt = function(id, content) {
    return { ...seed, id, title: `Synthetic ${id}`, command: `/${id}`, aliases: [], tags: ["synthetic"], description: "Local recovery fixture", body: content, versions: [{ id: "v1", promptId: id, label: "First", content: content + " previous", changelog: "Original", createdAt: stamp, createdBy: "local user", isDefault: false }, { id: "v2", promptId: id, label: "Saved final", content, changelog: "Saved revision", createdAt: stamp, createdBy: "local user", isDefault: true }], defaultVersionId: "v2", variants: [{ id: id + "-variant", promptId: id, name: "Short", suffix: "short", content: "Variant " + id, createdAt: stamp, updatedAt: stamp }], variables: { subject: { name: "subject", required: true, inputKind: "textarea", defaultValue: id } }, createdAt: stamp, updatedAt: stamp, usageCount: 0, useCount: 0, hostUseStats: {} };
  };
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), acceptDownloads: true, viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${source}`, `--load-extension=${source}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const page = await context.newPage();
  page.setDefaultTimeout(5e3);
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  const runtime = (message) => page.evaluate(async (message2) => {
    const r = await chrome.runtime.sendMessage(message2);
    if (!r.ok) throw Error(r.error);
    return r.data;
  }, message);
  const state = async () => ({ prompts: await runtime({ type: "PROMPTS_LIST" }), settings: await runtime({ type: "SETTINGS_GET" }) });
  const snapshot = () => page.evaluate(async () => {
    const key2 = "promptdeck:last-pre-import-backup";
    return (await chrome.storage.local.get(key2))[key2] ?? null;
  });
  const seed = (await state()).prompts[0], stamp = "2026-01-01T00:00:00.000Z";
  const a = prompt("recovery-a", "A SAVED {{subject}}"), b = prompt("import-b", "B NEW {{subject}}");
  await runtime({ type: "PROMPTS_REPLACE_ALL", prompts: [a] });
  const settingsA = { ...(await state()).settings, theme: "dark", trigger: ";;", rememberVariableValues: false };
  await runtime({ type: "SETTINGS_SAVE", settings: settingsA });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]')?.value === "Synthetic recovery-a");
  report.a = await state();
  report.noCopyBefore = await snapshot();
  report.initialControls = await page.getByRole("button").allTextContents();
  async function exportCurrent(label) {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export backup", exact: true }).click();
    const file = await download;
    const path = resolve(directory, label + ".json");
    await file.saveAs(path);
    return { name: file.suggestedFilename(), backup: JSON.parse(await readFile(path, "utf8")) };
  }
  report.cleanExport = await exportCurrent("clean-a");
  report.noCopyAfterCleanExport = await snapshot();
  const backupB = { kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", exportedAt: stamp, data: { prompts: [b], settings: { ...settingsA, theme: "light", trigger: "!!" } } };
  async function importReplace(name, backup) {
    await page.locator("input[type=file]").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(typeof backup === "string" ? backup : JSON.stringify(backup)) });
    const dialog = page.getByRole("dialog");
    await dialog.getByText(name, { exact: true }).waitFor();
    await dialog.getByRole("button", { name: /Replace all local data/ }).click();
    await dialog.getByPlaceholder("REPLACE").fill("REPLACE");
    const preview = await dialog.innerText();
    await dialog.getByRole("button", { name: "Apply import", exact: true }).click();
    await page.getByText(/Import complete/).first().waitFor();
    return preview;
  }
  report.importBPreview = await importReplace("synthetic-b.json", backupB);
  const key = "promptdeck:last-pre-import-backup";
  async function metadata() {
    return page.evaluate(() => new Promise((resolve2, reject) => {
      const request = indexedDB.open("PromptDeckDB");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("meta", "readonly");
        const get = tx.objectStore("meta").getAll();
        get.onsuccess = () => resolve2(get.result);
        get.onerror = () => reject(get.error);
        tx.oncomplete = () => db.close();
      };
    }));
  }
  async function savedState() {
    return { ...await state(), snapshotRaw: await snapshot(), meta: await metadata() };
  }
  async function downloadCopy(name) {
    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download pre-import backup", exact: true }).click();
    const download = await waiting;
    const path = resolve(directory, name + ".json");
    await download.saveAs(path);
    const bytes = await readFile(path);
    return { filename: download.suggestedFilename(), text: bytes.toString("utf8"), byteLength: bytes.length };
  }
  report.before = await savedState();
  report.beforeDownload = await downloadCopy("before-delete");
  report.actionText = await page.getByRole("button", { name: "Delete all data", exact: true }).innerText();
  page.once("dialog", async (dialog) => {
    report.cancelDialog = { type: dialog.type(), message: dialog.message() };
    await dialog.dismiss();
  });
  await page.getByRole("button", { name: "Delete all data", exact: true }).click();
  report.afterCancel = await savedState();
  page.once("dialog", async (dialog) => {
    report.acceptDialog = { type: dialog.type(), message: dialog.message() };
    await dialog.accept();
  });
  await page.getByRole("button", { name: "Delete all data", exact: true }).click();
  await page.waitForTimeout(300);
  report.afterDelete = await savedState();
  await page.reload();
  await page.getByRole("button", { name: "New prompt", exact: true }).first().waitFor();
  await page.waitForTimeout(150);
  report.afterReload = await savedState();
  report.afterDownload = await downloadCopy("after-delete");
  report.visibleAfter = await page.locator("body").innerText();
  await page.screenshot({ path: "/tmp/pd-o35-after-delete.png", fullPage: true });
  report.checks = { cancelRetainsPromptSettingsCopyMeta: JSON.stringify(report.before) === JSON.stringify(report.afterCancel), activePromptsDeleted: report.afterDelete.prompts.length === 0, noReseedingOnReload: report.afterReload.prompts.length === 0, settingsRetained: JSON.stringify(report.before.settings) === JSON.stringify(report.afterReload.settings), copyRawRetained: report.before.snapshotRaw === report.afterReload.snapshotRaw, metaRetained: JSON.stringify(report.before.meta) === JSON.stringify(report.afterReload.meta), downloadBytesRetained: report.beforeDownload.text === report.afterDownload.text && report.beforeDownload.byteLength === report.afterDownload.byteLength, recoveryCopyStillHasA: JSON.parse(report.afterDownload.text).data.prompts[0].id === "recovery-a" };
  report.chromium = context.browser()?.version();
  const artifactPaths = ["manifest.json", "content/index.js", "background/index.js",
    ...(await readdir(resolve(source, "assets"))).filter(name => /^options-.*\.js$/.test(name)).map(name => "assets/" + name)];
  report.provenance = { sourceRevision: revision, node: process.version,
    artifacts: await Promise.all(artifactPaths.map(async path => ({ path,
      sha256: createHash("sha256").update(await readFile(resolve(source, path))).digest("hex") }))) };
  console.log(JSON.stringify(report, null, 2));
  await writeFile(output, JSON.stringify(report, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
