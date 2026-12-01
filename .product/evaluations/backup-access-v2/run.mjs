import { chromium } from "playwright-core";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";

const extension = resolve(process.argv[2] ?? "dist");
const output = process.argv[3];
const profile = await mkdtemp(join(tmpdir(), "promptdeck-backup-access-"));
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
  // Enable file chooser interception before any keyboard activation.
  page.on("filechooser", () => {});
  page.setDefaultTimeout(5000);
  const records = [];
  const runtime = async (message) => {
    const response = await page.evaluate((request) => chrome.runtime.sendMessage(request), message);
    if (!response.ok) throw new Error(response.error);
    return response.data;
  };

  for (const width of [1280, 901, 900, 640]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(manager);
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    const disclosure = page.getByRole("button", { name: "Workspace & backups", exact: true });
    let disclosureOperated = false;
    if (await disclosure.isVisible()) {
      await disclosure.focus();
      await page.keyboard.press("Enter");
      disclosureOperated = await disclosure.getAttribute("aria-expanded") === "true";
    }
    const exportButton = page.getByRole("button", { name: "Export backup", exact: true });
    const importButton = page.getByRole("button", { name: "Import backup", exact: true });
    const exportVisible = await exportButton.isVisible();
    const importVisible = await importButton.isVisible();

    if (!exportVisible || !importVisible) {
      records.push({ width, disclosureOperated, exportVisible, importVisible, passed: false });
      continue;
    }
    await exportButton.focus();
    await page.keyboard.press("Tab");
    const forward = await importButton.evaluate((button) => document.activeElement === button);
    await page.getByRole("button", { name: "Export selected Markdown", exact: true }).focus();
    await page.keyboard.press("Shift+Tab");
    const backward = await importButton.evaluate((button) => document.activeElement === button);
    const initialPrompts = (await runtime({ type: "PROMPTS_LIST" })).length;
    const beforeInvalid = JSON.stringify(await runtime({ type: "PROMPTS_LIST" }));
    const choose = async (key, fixture) => {
      await importButton.focus();
      const selected = page.waitForEvent("filechooser");
      await page.keyboard.press(key);
      await (await selected).setFiles(fixture);
    };
    await choose("Enter", []);
    const emptySelectionPreserved = beforeInvalid === JSON.stringify(await runtime({ type: "PROMPTS_LIST" }));
    await choose("Enter", { name: "same-backup.json", mimeType: "application/json", buffer: Buffer.from("{ invalid") });
    await page.getByText("This file is not valid JSON.", { exact: true }).first().waitFor();
    const invalidPreserved = beforeInvalid === JSON.stringify(await runtime({ type: "PROMPTS_LIST" }));

    const downloading = page.waitForEvent("download");
    await exportButton.click();
    const backup = JSON.parse(await readFile(await (await downloading).path(), "utf8"));
    const fixturePrompt = structuredClone(backup.data.prompts[0]);
    fixturePrompt.id = `backup-access-${width}`;
    fixturePrompt.command = `/backup-access-${width}`;
    fixturePrompt.title = `Backup access ${width}`;
    fixturePrompt.aliases = [];
    fixturePrompt.versions = fixturePrompt.versions.map((version) => ({ ...version, promptId: fixturePrompt.id }));
    fixturePrompt.variants = fixturePrompt.variants.map((variant) => ({ ...variant, promptId: fixturePrompt.id }));
    backup.data.prompts.push(fixturePrompt);
    const file = { name: "same-backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) };
    await choose("Space", file);
    await page.getByText("same-backup.json", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Cancel", exact: true }).first().click();
    const cancelPreserved = (await runtime({ type: "PROMPTS_LIST" })).length === initialPrompts;
    await choose("Enter", file);
    await page.getByText("same-backup.json", { exact: true }).waitFor();
    const repeatPreview = true;
    await page.getByRole("button", { name: /Replace all local data/ }).click();
    const replacementGuard = await page.getByRole("button", { name: "Apply import", exact: true }).isDisabled();
    await page.getByRole("button", { name: /Merge safely/ }).click();
    await page.getByRole("button", { name: "Apply import", exact: true }).click();
    await page.getByText(/Import complete:/).first().waitFor();
    const finalPrompts = await runtime({ type: "PROMPTS_LIST" });
    const merged = finalPrompts.length === initialPrompts + 1 && finalPrompts.some((prompt) => prompt.id === fixturePrompt.id);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const editorReachable = await page.getByLabel("Prompt title", { exact: true }).isVisible();
    records.push({
      width, disclosureOperated, exportVisible, importVisible, forward, backward,
      emptySelectionPreserved, invalidPreserved, cancelPreserved, repeatPreview, replacementGuard, merged,
      overflow, editorReachable,
      passed: forward && backward && emptySelectionPreserved && invalidPreserved && cancelPreserved && repeatPreview && replacementGuard && merged && !overflow && editorReachable,
    });
    if (width === 640) await page.screenshot({ path: "/tmp/promptdeck-backup-640.png", fullPage: true });
  }
  const result = {
    evidenceType: "synthetic",
    browser: await page.evaluate(() => navigator.userAgent),
    records,
    passed: records.filter((record) => record.passed).length,
    total: records.length,
  };
  if (output) await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
