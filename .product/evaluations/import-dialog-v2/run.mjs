import { chromium } from "playwright-core";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const extension = resolve(process.argv[2] ?? "dist");
const output = process.argv[3];
const profile = await mkdtemp(join(tmpdir(), "promptdeck-dialog-behavior-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: chromium.executablePath(), headless: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage();
  page.on("filechooser", () => {});
  page.setDefaultTimeout(5000);
  const cases = [];
  const active = () => page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    text: document.activeElement?.textContent?.trim(),
    inside: Boolean(document.activeElement?.closest("dialog")),
  }));
  for (const width of [1280, 900, 640, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(url);
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    const reveal = page.getByRole("button", { name: "Workspace & backups", exact: true });
    if (await reveal.isVisible()) await reveal.click();
    const exporting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export backup", exact: true }).click();
    const backup = await readFile(await (await exporting).path());
    const open = async () => {
      await page.getByRole("button", { name: "Import backup", exact: true }).focus();
      const choosing = page.waitForEvent("filechooser");
      await page.keyboard.press("Enter");
      await (await choosing).setFiles({ name: "dialog-behavior.json", mimeType: "application/json", buffer: backup });
      await page.getByRole("dialog", { name: "Backup & migration", exact: true }).waitFor();
    };
    await open();
    const dialog = page.getByRole("dialog", { name: "Backup & migration", exact: true });
    const entry = await active();
    await page.keyboard.press("Shift+Tab");
    const reverseFromHeading = await active();
    await page.keyboard.press("Tab");
    const titleVisible = await dialog.getByRole("heading", { name: "Backup & migration" }).evaluate((heading) => {
      const rect = heading.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight;
    });
    let contained = true;
    for (const key of ["Tab", "Shift+Tab"]) {
      for (let step = 0; step < 14; step += 1) {
        await page.keyboard.press(key);
        contained &&= (await active()).inside;
      }
    }
    await page.locator("button").evaluateAll((buttons) => buttons.find((button) => button.textContent?.trim() === "Export backup")?.focus());
    const backgroundBlocked = (await active()).inside;
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    const escapeRestored = (await active()).text === "Import backup";
    await open();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).last().click();
    await dialog.waitFor({ state: "hidden" });
    const cancelRestored = (await active()).text === "Import backup";
    await open();
    await dialog.getByRole("button", { name: /Replace all local data/ }).click();
    const replaceGuard = await dialog.getByRole("button", { name: "Apply import", exact: true }).isDisabled();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).last().focus();
    await page.keyboard.press("Tab");
    const disabledEndpointWrapped = await dialog.getByRole("button", { name: "Cancel", exact: true }).first().evaluate((button) => document.activeElement === button);
    await dialog.getByRole("button", { name: /Merge safely/ }).click();
    await dialog.getByRole("button", { name: "Apply import", exact: true }).click();
    await page.getByText(/Import complete:/).first().waitFor();
    const successClosed = await page.getByRole("dialog").count() === 0;
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    cases.push({ width, entry, reverseFromHeading, titleVisible, contained, backgroundBlocked, escapeRestored, cancelRestored, replaceGuard, disabledEndpointWrapped, successClosed, overflow,
      passed: entry.inside && entry.tag === "H2" && reverseFromHeading.inside && reverseFromHeading.text === "Apply import" && titleVisible && contained && backgroundBlocked && escapeRestored && cancelRestored && replaceGuard && disabledEndpointWrapped && successClosed && !overflow });
    if (width === 375) {
      await open();
      await page.screenshot({ path: "/tmp/promptdeck-dialog-375.png", fullPage: true });
      await page.keyboard.press("Escape");
    }
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup", exact: true }).click();
  const buffer = await readFile(await (await downloading).path());
  await page.getByRole("button", { name: "Import backup", exact: true }).focus();
  const choose = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await choose).setFiles({ name: "busy-dialog.json", mimeType: "application/json", buffer });
  await page.getByRole("dialog").waitFor();
  await page.evaluate(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = function(message, callback) {
      if (message.type === "PROMPTS_REPLACE_ALL") {
        window.releaseImport = () => original(message, callback);
      } else {
        return original(message, callback);
      }
    };
  });
  await page.getByRole("button", { name: "Apply import", exact: true }).click();
  await page.waitForFunction(() => typeof window.releaseImport === "function");
  const focusAfterBusy = await active();
  await page.keyboard.press("Tab");
  const firstBusyTab = await active();
  await page.keyboard.press("Shift+Tab");
  const firstBusyReverseTab = await active();
  await page.keyboard.press("Escape");
  const busyKeptOpen = await page.getByRole("dialog").isVisible();
  const busyCancelDisabled = await page.getByRole("button", { name: "Cancel", exact: true }).first().isDisabled();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  const busyFocus = await active();
  await page.evaluate(() => window.releaseImport());
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  cases.push({ name: "busy cancel boundary with held request", focusAfterBusy, firstBusyTab, firstBusyReverseTab, busyKeptOpen, busyCancelDisabled, busyFocus,
    passed: [focusAfterBusy, firstBusyTab, firstBusyReverseTab, busyFocus].every((focus) => focus.inside && focus.tag === "H2") && busyKeptOpen && busyCancelDisabled });
  const result = { evidenceType: "synthetic", cases, passed: cases.filter((item) => item.passed).length, total: cases.length };
  if (output) await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
