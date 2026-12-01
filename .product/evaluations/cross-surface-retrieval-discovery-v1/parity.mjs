import { chromium } from "playwright-core";
import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { prompts, stamp } from "./fixture.mjs";
const [source, revision, output = "/tmp/pd-alias-parity-result.json"] = process.argv.slice(2);
if (!source || !revision) throw Error("Usage: node parity.mjs SOURCE REVISION [OUTPUT]");
const directory = await mkdtemp(resolve(tmpdir(), "pd-alias-parity-"));
const backup = { kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", exportedAt: stamp, data: { prompts } };
const backupPath = resolve(directory, "identical-backup.json");
await writeFile(backupPath, JSON.stringify(backup));
const cli = (...args) => {
  const r = spawnSync(process.execPath, [resolve(source, "bin/promptdeck.mjs"), ...args], { encoding: "utf8", env: { ...process.env, PROMPTDECK_LIBRARY: resolve(directory, "library.json") } });
  return { args, status: r.status, stdout: r.stdout, stderr: r.stderr };
};
const report = { evidenceType: "synthetic-actual-CLI-browser-parity", source, revision, fixtureSha256: createHash("sha256").update(JSON.stringify(prompts)).digest("hex"), cli: [cli("import", backupPath, "--mode", "replace"), ...["/review-patch", "/gatecheck", "/zzqqnope"].map((cue) => cli("print", cue, "--exact"))], browser: [] };
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end('<textarea aria-label="Fake editor"></textarea>');
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = await mkdtemp(resolve(tmpdir(), "pd-alias-browser-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), args: [`--disable-extensions-except=${source}/dist`, `--load-extension=${source}/dist`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const manager = await context.newPage();
  manager.setDefaultTimeout(5e3);
  await manager.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await manager.getByLabel("Prompt title", { exact: true }).waitFor();
  await manager.locator("input[type=file]").setInputFiles(backupPath);
  const dialog = manager.getByRole("dialog");
  await dialog.getByRole("button", { name: /Replace all local data/ }).click();
  await dialog.getByPlaceholder("REPLACE").fill("REPLACE");
  await dialog.getByRole("button", { name: "Apply import", exact: true }).click();
  await manager.getByText(/Import complete/).first().waitFor();
  for (const cue of ["/review-patch", "/gatecheck", "/zzqqnope"]) {
    await manager.getByLabel("Search prompts", { exact: true }).fill(cue);
    await manager.waitForTimeout(100);
    const managerRows = await manager.locator(".pd-sidebar-prompts button").allTextContents();
    const page = await context.newPage();
    page.setDefaultTimeout(5e3);
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.locator("#promptdeck-root").waitFor({ state: "attached" });
    await page.waitForTimeout(150);
    const field = page.getByLabel("Fake editor");
    await field.fill("BEFORE\n\nAFTER");
    await field.evaluate((e) => e.setSelectionRange(7, 7));
    await page.keyboard.type(";;" + cue.slice(1));
    await page.locator(".pd-root").waitFor({ state: "visible" });
    if (cue !== "/zzqqnope") await page.locator(".pd-title").filter({ hasText: "Review patch" }).waitFor();
    await page.waitForTimeout(100);
    const palette = await page.locator(".pd-root").innerText();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    report.browser.push({ cue, managerRows, palette, finalValue: await field.inputValue(), caret: await field.evaluate((e) => [e.selectionStart, e.selectionEnd]) });
    await page.close();
  }
  report.chromium = context.browser()?.version();
  await writeFile(output, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await context?.close();
  await new Promise((r) => server.close(r));
  await rm(profile, { recursive: true, force: true });
  await rm(directory, { recursive: true, force: true });
}
