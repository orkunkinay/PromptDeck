import { chromium } from "playwright-core";
import { mkdtemp, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
const [sourceArg, revision, output = "/tmp/pd-o34-discovery.json"] = process.argv.slice(2);
if (!sourceArg || !revision) throw Error("Usage: node run.mjs <dist> <revision> [output-json]");
const source = resolve(sourceArg);
const directory = await mkdtemp(resolve(tmpdir(), "pd-o34-artifacts-")), profile = await mkdtemp(resolve(tmpdir(), "pd-o34-profile-"));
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
    const key = "promptdeck:last-pre-import-backup";
    return (await chrome.storage.local.get(key))[key] ?? null;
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
  report.b = await state();
  report.postImportControls = await page.getByRole("button").allTextContents();
  report.postImportVisibleText = await page.locator("body").innerText();
  await page.screenshot({ path: "/tmp/pd-o34-post-import.png", fullPage: true });
  report.routineExportB = await exportCurrent("current-b");
  report.diagnosticSnapshotRaw = await snapshot();
  report.diagnosticSnapshot = JSON.parse(report.diagnosticSnapshotRaw);
  const beforeRead = await state();
  await writeFile(resolve(directory, "diagnostic-pre-import-a.json"), report.diagnosticSnapshotRaw);
  report.readNonmutating = JSON.stringify(beforeRead) === JSON.stringify(await state());
  report.recoveryPreview = await importReplace("diagnostic-pre-import-a.json", report.diagnosticSnapshotRaw);
  report.restored = await state();
  report.snapshotAfterRecovery = JSON.parse(await snapshot());
  report.checks = { cleanNoCopy: report.noCopyBefore === null && report.noCopyAfterCleanExport === null, cleanExportMatchesA: JSON.stringify(report.cleanExport.backup.data) === JSON.stringify(report.a), routineExportMatchesB: JSON.stringify(report.routineExportB.backup.data) === JSON.stringify(report.b), snapshotMatchesA: JSON.stringify(report.diagnosticSnapshot.data) === JSON.stringify(report.a), recoveredExactA: JSON.stringify(report.restored) === JSON.stringify(report.a), recoveryReplacesSafetySlotWithB: JSON.stringify(report.snapshotAfterRecovery.data) === JSON.stringify(report.b), readNonmutating: report.readNonmutating };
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
