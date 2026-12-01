import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(resolve("node_modules/playwright-core/index.mjs")));
const extension = resolve(process.argv[2]);
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-preview-race-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1280, height: 800 },
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const manager = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const importer = await context.newPage();
  const editor = await context.newPage();
  importer.setDefaultTimeout(5000);
  editor.setDefaultTimeout(5000);
  await Promise.all([importer.goto(manager), editor.goto(manager)]);
  await Promise.all([importer.getByLabel("Prompt title").waitFor(), editor.getByLabel("Prompt title").waitFor()]);
  const commands = () => importer.evaluate(async () => {
    const response = await chrome.runtime.sendMessage({ type: "PROMPTS_LIST" });
    return response.data.map((prompt) => prompt.command);
  });
  const downloadEvent = importer.waitForEvent("download");
  await importer.getByRole("button", { name: "Export backup", exact: true }).click();
  const download = await downloadEvent;
  const buffer = await readFile(await download.path());
  await importer.locator("input[type=file]").setInputFiles({
    name: "earlier-snapshot.json", mimeType: "application/json", buffer,
  });
  await importer.getByText("earlier-snapshot.json", { exact: true }).waitFor();
  const previewCommands = await commands();

  const title = editor.getByLabel("Prompt title", { exact: true });
  const previousTitle = await title.inputValue();
  await editor.getByRole("button", { name: "New prompt", exact: true }).click();
  await editor.waitForFunction((previous) => document.querySelector('[aria-label="Prompt title"]')?.value !== previous, previousTitle);
  await title.fill("Concurrent synthetic prompt");
  await editor.getByLabel("Command", { exact: true }).fill("concurrent-synthetic");
  await editor.locator("textarea").first().fill("This draft was saved in the second manager tab.");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await editor.getByText("Saved locally", { exact: true }).first().waitFor();
  await importer.getByRole("button", { name: /Concurrent synthetic prompt/ }).waitFor();
  const beforeApply = await commands();
  await importer.getByRole("button", { name: "Apply import", exact: true }).click();
  await importer.getByText(/Import complete/).first().waitFor();
  const afterApply = await commands();

  console.log(JSON.stringify({
    evidenceType: "synthetic", previewCommands, beforeApply, afterApply,
    retainedConcurrentPrompt: afterApply.includes("/concurrent-synthetic"),
  }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
