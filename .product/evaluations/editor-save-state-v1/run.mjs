import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(resolve("node_modules/playwright-core/index.mjs")));
const extension = resolve(process.argv[2]);
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-status-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const manager = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage();
  page.setDefaultTimeout(5000);

  const cases = [
    ["title control", () => page.getByLabel("Prompt title", { exact: true }).fill("Synthetic revised title")],
    ["variant name", () => page.getByLabel("Variant name").first().fill("Synthetic variant")],
    ["variant added", () => page.getByRole("button", { name: "Add variant" }).click()],
    ["placeholder default", () => page.getByPlaceholder("Default value metadata").first().fill("Synthetic default")],
    ["placeholder input type", () => page.getByPlaceholder("Default value metadata").first()
      .locator("..").getByRole("combobox").selectOption("select")],
  ];
  const results = [];
  for (const [name, edit] of cases) {
    await page.goto(manager);
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    await page.getByRole("button", { name: /Paper Reading Framework/ }).click();
    await page.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]')?.value === "Paper Reading Framework");
    await page.getByText("Saved", { exact: true }).first().waitFor();
    const status = page.getByText(/^(Saved|Unsaved changes)$/, { exact: true }).first();
    await status.waitFor();
    const before = await status.textContent();
    await edit();
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    results.push({ name, before, after: await status.textContent() });
  }
  console.log(JSON.stringify({ evidenceType: "synthetic", results }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
