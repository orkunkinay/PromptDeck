import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const extension = resolve(process.argv[2] ?? "dist");
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-import-freshness-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1280, height: 800 }
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const importer = await context.newPage();
  const editor = await context.newPage();
  importer.setDefaultTimeout(5000);
  editor.setDefaultTimeout(5000);
  await Promise.all([importer.goto(url), editor.goto(url)]);
  await Promise.all([importer.getByLabel("Prompt title").waitFor(), editor.getByLabel("Prompt title").waitFor()]);
  const runtime = async (message) => {
    const response = await editor.evaluate((input) => chrome.runtime.sendMessage(input), message);
    if (!response.ok) throw new Error(response.error);
    return response.data;
  };
  const snapshot = () => runtime({ type: "PROMPTS_LIST" });
  const initial = await snapshot();
  const downloadEvent = importer.waitForEvent("download");
  await importer.getByRole("button", { name: "Export backup", exact: true }).click();
  const backup = await readFile(await (await downloadEvent).path());
  const openPreview = async () => {
    await importer.locator("input[type=file]").setInputFiles({ name: "earlier-snapshot.json", mimeType: "application/json", buffer: backup });
    await importer.getByText("earlier-snapshot.json", { exact: true }).waitFor();
  };
  const apply = importer.getByRole("button", { name: "Apply import", exact: true });
  await openPreview();
  const title = editor.getByLabel("Prompt title", { exact: true });
  const previousTitle = await title.inputValue();
  await editor.getByRole("button", { name: "New prompt", exact: true }).click();
  await editor.waitForFunction((previous) => document.querySelector('[aria-label="Prompt title"]')?.value !== previous, previousTitle);
  await title.fill("Concurrent synthetic prompt");
  await editor.getByLabel("Command", { exact: true }).fill("concurrent-synthetic");
  await editor.locator("textarea").first().fill("Saved after preview.");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await editor.getByText("Saved locally", { exact: true }).first().waitFor();
  const settings = await runtime({ type: "SETTINGS_GET" });
  await runtime({ type: "SETTINGS_SAVE", settings: { ...settings, theme: "dark" } });
  const beforeApply = await snapshot();
  await apply.click();
  await importer.getByRole("status").filter({ hasText: "Review the refreshed import preview" }).waitFor();
  const afterRejection = await snapshot();
  const settingsAfterRejection = await runtime({ type: "SETTINGS_GET" });
  const safetyCopy = await importer.evaluate(async () => {
    const value = await chrome.storage.local.get("promptdeck:last-pre-import-backup");
    return JSON.parse(value["promptdeck:last-pre-import-backup"]).data;
  });
  await apply.click();
  await importer.getByText(/Import complete:/).first().waitFor();
  const afterReviewedApply = await snapshot();
  const settingsAfterReviewedApply = await runtime({ type: "SETTINGS_GET" });

  await openPreview();
  await importer.getByRole("button", { name: /Replace all local data/ }).click();
  await importer.getByPlaceholder("REPLACE", { exact: true }).fill("REPLACE");
  const current = (await snapshot())[0];
  await runtime({ type: "PROMPTS_RECORD_USAGE", id: current.id, host: "synthetic.invalid" });
  await apply.click();
  await importer.getByRole("status").filter({ hasText: "Review the refreshed import preview" }).waitFor();
  const confirmation = await importer.getByPlaceholder("REPLACE", { exact: true }).inputValue();
  const replaceDisabled = await apply.isDisabled();
  await importer.getByRole("button", { name: "Cancel", exact: true }).first().click();
  const afterCancel = await snapshot();

  const cases = [
    { name: "stale addition retains saved records", passed: JSON.stringify(beforeApply) === JSON.stringify(afterRejection) },
    { name: "reviewed safe merge retains concurrent prompt", passed: afterReviewedApply.length === initial.length + 1 && afterReviewedApply.some((prompt) => prompt.command === "/concurrent-synthetic") },
    { name: "safe merge preserves newer settings", passed: settingsAfterRejection.theme === "dark" && settingsAfterReviewedApply.theme === "dark" },
    { name: "safety copy captures committed state before attempt", passed: safetyCopy.prompts.length === beforeApply.length && safetyCopy.settings.theme === "dark" },
    { name: "stale replacement clears confirmation", passed: confirmation === "" && replaceDisabled },
    { name: "cancelled refreshed preview retains records", passed: afterCancel.length === afterReviewedApply.length }
  ];
  const result = { evidenceType: "synthetic", passed: cases.filter((entry) => entry.passed).length, total: cases.length, initialCount: initial.length, beforeApplyCount: beforeApply.length, afterRejectedCount: afterRejection.length, afterReviewedCount: afterReviewedApply.length, cases };
  console.log(JSON.stringify(result, null, 2));
  if (result.passed !== result.total) process.exitCode = 1;
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
