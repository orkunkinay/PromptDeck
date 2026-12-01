import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const dist = resolve(process.argv[2] ?? "dist");
const profile = await mkdtemp(join(tmpdir(), "pd-browser-metadata-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  const title = page.getByLabel("Prompt title", { exact: true });
  await title.waitFor();
  const previousTitle = await title.inputValue();
  await page.getByRole("button", { name: "New prompt", exact: true }).click();
  await page.waitForFunction((previous) => document.querySelector('[aria-label="Prompt title"]')?.value !== previous, previousTitle);
  const command = "/rsi-browser-variables";
  const names = process.argv[3] === "all"
    ? ["ordinary", "constructor", "toString", "__proto__"]
    : ["ordinary"];
  const body = names.map((name) => `{{${name}}}`).join(" ");
  await title.fill("RSI browser placeholder probe");
  await page.getByLabel("Command", { exact: true }).fill(command);
  await page.locator("textarea").first().fill(body);
  const fields = page.getByPlaceholder("Default value metadata");
  const saveAndReload = async () => {
    for (const [index, name] of names.entries()) {
      await fields.nth(index).fill(`${name} default`);
    }
    const beforeSave = await fields.evaluateAll((inputs) => inputs.map((input) => input.value));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    try {
      await page.getByText("Saved locally", { exact: true }).first().waitFor();
    } catch (error) {
      console.error((await page.locator("body").innerText()).split("\n").filter((line) => /save|clone|error|invalid/i.test(line)));
      throw error;
    }
    await page.reload();
    await page.getByRole("button", { name: /RSI browser placeholder probe/ }).click();
    return {
      beforeSave,
      afterReload: await fields.evaluateAll((inputs) => inputs.map((input) => input.value)),
      bodyRetained: await page.locator("textarea").first().inputValue() === body,
    };
  };
  console.log(JSON.stringify({
    evidenceType: "synthetic",
    introducingVariables: await saveAndReload(),
    editingExistingVariables: await saveAndReload(),
  }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
