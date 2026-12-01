import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const extension = resolve(process.argv[2] ?? "dist");
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-backup-keys-"));
let context;

try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: chromium.executablePath(),
    headless: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const manager = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage();
  page.setDefaultTimeout(5_000);

  const cases = [];
  for (const width of [1280, 901, 900, 640]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(manager);
    await page.getByLabel("Prompt title", { exact: true }).waitFor();

    const exportBackup = page.getByRole("button", { name: "Export backup", exact: true });
    const importBackup = page.getByText("Import backup", { exact: true });
    const exportVisible = await exportBackup.isVisible();
    const importVisible = await importBackup.isVisible();
    if (!exportVisible || !importVisible) {
      cases.push({ width, exportVisible, importVisible });
      continue;
    }

    await exportBackup.focus();
    await page.keyboard.press("Tab");
    const forward = await page.evaluate(() => {
      const field = document.activeElement;
      return (field?.getAttribute("aria-label") ?? field?.textContent ?? "").trim();
    });

    await page.getByRole("button", { name: "Export selected Markdown", exact: true }).focus();
    await page.keyboard.press("Shift+Tab");
    const backward = await page.evaluate(() => {
      const field = document.activeElement;
      return (field?.getAttribute("aria-label") ?? field?.textContent ?? "").trim();
    });

    const keyboardReachable = forward === "Import backup" && backward === "Import backup";
    const countPrompts = () => page.evaluate(async () => {
      const result = await chrome.runtime.sendMessage({ type: "PROMPTS_LIST" });
      return result.data.length;
    });
    const initialPrompts = await countPrompts();
    const chooserEvent = page.waitForEvent("filechooser");
    if (keyboardReachable) {
      await page.keyboard.press("Enter");
    } else {
      await importBackup.click();
    }
    const chooser = await chooserEvent;
    await chooser.setFiles({
      name: "synthetic-invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from("{ malformed"),
    });

    const error = page.getByText("This file is not valid JSON.", { exact: true }).first();
    await error.waitFor();
    cases.push({
      width,
      exportVisible,
      importVisible,
      forward,
      backward,
      keyboardReachable,
      chooserOpenedBy: keyboardReachable ? "keyboard" : "pointer",
      invalidFeedback: await error.textContent(),
      initialPrompts,
      promptsAfterInvalid: await countPrompts(),
    });
  }

  console.log(JSON.stringify({
    evidenceType: "synthetic",
    browser: await page.evaluate(() => navigator.userAgent),
    cases,
  }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
