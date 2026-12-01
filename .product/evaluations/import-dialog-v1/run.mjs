import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(resolve("node_modules/playwright-core/index.mjs")));
const extension = resolve(process.argv[2]);
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-import-dialog-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1280, height: 800 },
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const page = await context.newPage();
  page.on("filechooser", () => {});
  page.setDefaultTimeout(5000);
  const active = () => page.evaluate(() => ({
    text: (document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent ?? "").trim().slice(0, 100),
    inDialog: Boolean(document.activeElement?.closest("dialog, [role=dialog]")),
  }));
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup", exact: true }).click();
  const download = await downloadEvent;
  const buffer = await readFile(await download.path());
  const importButton = page.getByRole("button", { name: "Import backup", exact: true });
  await importButton.focus();
  const chooserEvent = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  const chooser = await chooserEvent;
  await chooser.setFiles({ name: "dialog-seed.json", mimeType: "application/json", buffer });
  const filename = page.getByText("dialog-seed.json", { exact: true });
  await filename.waitFor();
  const roleDialogs = await page.getByRole("dialog").count();
  const focusAfterOpen = await active();
  await page.keyboard.press("Tab");
  const focusAfterTab = await active();
  await page.keyboard.press("Escape");
  const remainsAfterEscape = await filename.isVisible();
  const focusAfterEscape = await active();
  if (remainsAfterEscape) {
    await page.getByRole("button", { name: "Cancel", exact: true }).first().focus();
    await page.keyboard.press("Enter");
  }
  await filename.waitFor({ state: "hidden" });
  console.log(JSON.stringify({
    evidenceType: "synthetic",
    roleDialogs,
    focusAfterOpen,
    focusAfterTab,
    remainsAfterEscape,
    focusAfterEscape,
    focusAfterClose: await active(),
  }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
