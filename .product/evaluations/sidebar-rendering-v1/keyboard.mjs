import { chromium } from "playwright-core";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { makeLibrary } from "./fixtures.mjs";

const extension = resolve(process.argv[2] ?? "dist");
const output = resolve(process.argv[3] ?? "/tmp/promptdeck-sidebar-keyboard.json");
const data = makeLibrary(5000);
const result = { evidenceType: "synthetic", checks: [] };
const temporary = await mkdtemp(resolve(tmpdir(), "promptdeck-sidebar-keys-"));
let context;

try {
  context = await chromium.launchPersistentContext(temporary, {
    headless: true, executablePath: process.env.PROMPTDECK_CHROMIUM ?? chromium.executablePath(),
    args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
    viewport: { width: 1280, height: 900 }
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  await page.goto("chrome-extension://" + new URL(worker.url()).host + "/src/options/index.html");
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  await page.evaluate(async (prompts) => {
    const response = await chrome.runtime.sendMessage({ type: "PROMPTS_REPLACE_ALL", prompts });
    if (!response.ok) throw new Error(response.error);
  }, data);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll(".pd-sidebar-prompts button").length === 5000);
  const saved = await page.evaluate(async () => (await chrome.runtime.sendMessage({ type: "PROMPTS_LIST" })).data);
  const rows = page.locator(".pd-sidebar-prompts button");
  for (const width of [1280, 640]) {
    await page.setViewportSize({ width, height: width === 1280 ? 900 : 800 });
    for (const index of [0, 2499, 4999]) {
      const row = rows.nth(index);
      await row.focus();
      await page.keyboard.press("Enter");
      const expected = saved.find(({ id }) => id === data[index].id);
      await page.waitForFunction((title) =>
        document.querySelector('[aria-label="Prompt title"]')?.value === title, expected.title);
      const observed = await row.evaluate((button) => {
        const list = button.closest(".pd-sidebar-prompts");
        const box = button.getBoundingClientRect();
        const container = list.getBoundingClientRect();
        return {
          focused: button === document.activeElement,
          visibleInList: box.bottom >= container.top && box.top <= container.bottom,
          selected: button.getAttribute("aria-current"),
          rowHeight: box.height,
          scrollHeight: list.scrollHeight
        };
      });
      const content = await page.getByRole("textbox", { name: "Prompt content", exact: true }).inputValue();
      result.checks.push({
        width, index, ...observed, exactSavedContent: content === expected.versions[0].content,
        accessibleName: (await row.ariaSnapshot()).split("\n")[0],
        passed: observed.focused && observed.visibleInList && observed.selected === "true" &&
          content === expected.versions[0].content
      });
    }
  }
  result.passed = result.checks.every(({ passed }) => passed);
  await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({ output, passed: result.passed, checks: result.checks.length }));
} finally {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
}
