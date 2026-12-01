import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(resolve("node_modules/playwright-core/index.mjs")));
const extension = resolve(process.argv[2]);
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-compare-"));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    viewport: { width: 1280, height: 800 },
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const manager = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const title = page.getByLabel("Prompt title", { exact: true });
  await page.goto(manager);
  await title.waitFor();

  const results = [];
  for (const lineCount of [100, 1000, 3000]) {
    const titleText = `Synthetic comparison ${lineCount}`;
    const body = Array.from({ length: lineCount }, (_, index) =>
      `Step ${index + 1}: inspect synthetic case and record whether the response meets the expected criteria.`).join("\n");
    await page.evaluate(async ({ titleText, body }) => {
      const { data: [seed] } = await chrome.runtime.sendMessage({ type: "PROMPTS_LIST" });
      const prompt = {
        ...seed,
        title: titleText, command: "/synthetic-compare", aliases: [], variants: [], variables: {}, body,
        versions: [{ ...seed.versions[0], id: "v1", label: "Original", content: body, isDefault: true }],
        defaultVersionId: "v1",
      };
      const result = await chrome.runtime.sendMessage({ type: "PROMPTS_REPLACE_ALL", prompts: [prompt] });
      if (!result.ok) throw new Error(result.error);
    }, { titleText, body });
    await page.waitForFunction((expected) => document.querySelector('[aria-label="Prompt title"]')?.value === expected, titleText);

    for (const width of [1280, 640]) {
      await page.setViewportSize({ width, height: 800 });
      const samples = [];
      for (let count = 0; count < 3; count += 1) {
        const start = performance.now();
        await page.goto(manager, { waitUntil: "domcontentloaded" });
        await page.waitForFunction((expected) => document.querySelector('[aria-label="Prompt title"]')?.value === expected, titleText);
        const readyMs = performance.now() - start;
        const diffRows = await page.locator('[aria-label="Version diff"] > div').count();
        samples.push({ editorReadyMs: readyMs, diffRows });
      }
      results.push({ lineCount, width, samples });
    }
  }
  console.log(JSON.stringify({ evidenceType: "synthetic", results }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
