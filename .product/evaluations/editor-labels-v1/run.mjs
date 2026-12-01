import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(resolve("node_modules/playwright-core/index.mjs")));
const extension = resolve(process.argv[2]);
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-editor-labels-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  await page.getByRole("button", { name: /Paper Reading Framework/ }).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]')?.value === "Paper Reading Framework");

  const nameLine = async (locator) => (await locator.ariaSnapshot()).split("\n")[0];
  const section = (name) => page.getByRole("heading", { name, exact: true }).locator("xpath=ancestor::section[1]");
  const placeholders = [];
  for (const code of await section("Placeholders").locator("code").all()) {
    const row = code.locator("../..");
    placeholders.push({
      token: await code.textContent(),
      inputType: await nameLine(row.locator("select")),
      defaultValue: await nameLine(row.locator("input")),
    });
  }
  const variantContent = [];
  for (const textarea of await section("Variants").locator("textarea").all()) {
    variantContent.push(await nameLine(textarea));
  }
  console.log(JSON.stringify({
    evidenceType: "synthetic",
    promptContent: await nameLine(section("Prompt content").locator("textarea").first()),
    placeholders,
    variantContent,
    controls: {
      tags: await page.getByRole("textbox", { name: "Tags", exact: true }).count(),
      description: await page.getByRole("textbox", { name: "Description", exact: true }).count(),
      promptTitle: await page.getByRole("textbox", { name: "Prompt title", exact: true }).count(),
    },
  }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
