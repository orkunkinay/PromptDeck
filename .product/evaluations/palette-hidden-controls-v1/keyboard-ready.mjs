import { pathToFileURL } from "node:url";
const repo = process.argv[4] || process.cwd();
const { chromium } = await import(
  pathToFileURL(resolve(repo, "node_modules/playwright-core/index.mjs"))
);
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
const extension = resolve(process.argv[2]);
const output = process.argv[3];
const profile = await mkdtemp(join(tmpdir(), "pd-keyboard-"));
const server = createServer((req, res) => {
  res.setHeader("content-type", "text/html");
  res.end(
    `<!doctype html><button id="before">Before</button><textarea id="editor"></textarea><button id="after">After</button><script>window.submissions=0;editor.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.defaultPrevented)window.submissions++});</script>`,
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: chromium.executablePath(),
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.locator("#promptdeck-root").waitFor({ state: "attached" });
  await page.waitForTimeout(200);
  const setup = async () => {
    await page.locator("#editor").fill("");
    await page.locator("#editor").pressSequentially(";;zzzzzz");
    await page.getByText("No matching prompt", { exact: true }).waitFor();
    await page.getByText("Esc dismiss · Tab next", { exact: true }).waitFor();
  };
  const results = [];
  for (const key of ["Tab", "Shift+Tab", "Enter", "Escape"]) {
    await setup();
    const hint = await page.locator(".pd-hint").innerText();
    await page.keyboard.press(key);
    await page.waitForTimeout(50);
    results.push({
      key,
      hint,
      value: await page.locator("#editor").inputValue(),
      focus: await page.evaluate(() => document.activeElement.id),
      paletteHidden: await page.locator(".pd-root").evaluate((el) => el.hidden),
      submissions: await page.evaluate(() => window.submissions),
    });
  }
  await page.locator("#editor").fill("");
  await page.locator("#editor").pressSequentially(";;paper");
  await page.keyboard.press("Tab");
  await page.waitForTimeout(100);
  results.push({
    key: "matching Tab",
    value: await page.locator("#editor").inputValue(),
    focus: await page.evaluate(() => document.activeElement.id),
    submissions: await page.evaluate(() => window.submissions),
  });
  console.log(JSON.stringify(results, null, 2));
  if (output) await writeFile(output, JSON.stringify(results, null, 2));
} finally {
  await context?.close();
  await new Promise((resolve) => server.close(resolve));
  await rm(profile, { recursive: true, force: true });
}
