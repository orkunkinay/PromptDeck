import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(
  pathToFileURL(resolve("node_modules/playwright-core/index.mjs"))
);
const extension = resolve(process.argv[2]);
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-insertion-"));
const fixture = `
  <div contenteditable="true" role="textbox" aria-label="Synthetic draft" style="white-space:pre-wrap"></div>
  <script>
    window.log = [];
    const field = document.querySelector('[role="textbox"]');
    if (new URLSearchParams(location.search).get("editor") === "rich") field.className = "ProseMirror";
    field.addEventListener("beforeinput", (event) => {
      if (event.isTrusted || !event.data?.includes("structured research brief")) return;
      const mode = new URLSearchParams(location.search).get("mode");
      if (mode !== "allow") event.preventDefault();
      if (mode === "handled") field.textContent = field.textContent.replace(";;paper", event.data);
      window.log.push({ prevented: event.defaultPrevented, mode });
    });
  </script>`;
const server = createServer((_request, response) => {
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(fixture);
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const results = [];
  for (const editorKind of ["generic", "rich"]) {
    for (const mode of ["allow", "block", "handled"]) {
      await page.goto(
        `http://127.0.0.1:${server.address().port}/?mode=${mode}&editor=${editorKind}`,
      );
      const editor = page.getByRole("textbox", { name: "Synthetic draft" });
      const prefix = "Text before ";
      const suffix = " text after";
      await editor.fill(prefix + suffix);
      await editor.evaluate((field, at) => {
        const range = document.createRange();
        range.setStart(field.firstChild, at);
        range.collapse(true);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }, prefix.length);
      await page.keyboard.type(";;paper");
      await page
        .locator(".pd-title")
        .filter({ hasText: "Paper Reading Framework" })
        .waitFor();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => window.log.length >= 1);
      const value = await editor.innerText();
      results.push({
        editorKind,
        mode,
        events: await page.evaluate(() => window.log),
        commandRetained: value.includes(";;paper"),
        promptInserted: value.includes("structured research brief"),
        prefixRetained: value.startsWith(prefix),
        suffixRetained: value.endsWith(suffix),
      });
    }
  }
  console.log(JSON.stringify({ evidenceType: "synthetic", results }, null, 2));
} finally {
  await context?.close();
  await new Promise((done) => server.close(done));
  await rm(profile, { recursive: true, force: true });
}
