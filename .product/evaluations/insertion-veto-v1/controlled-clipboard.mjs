import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(resolve("node_modules/playwright-core/index.mjs")));
const extension = resolve(process.argv[2]);
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-insertion-"));
const fixture = `
  <textarea aria-label="Synthetic draft"></textarea>
  <script>
    window.log = [];
    const field = document.querySelector("textarea");
    field.addEventListener("beforeinput", (event) => {
      if (event.isTrusted || !event.data?.includes("structured research brief")) return;
      const mode = new URLSearchParams(location.search).get("mode");
      if (mode !== "allow") event.preventDefault();
      if (mode === "handled") field.value = field.value.replace(";;paper", event.data);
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
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const extensionOrigin = `chrome-extension://${new URL(worker.url()).host}`;
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const devtools = await context.newCDPSession(page);
  let isolatedContext;
  devtools.on("Runtime.executionContextsCleared", () => { isolatedContext = undefined; });
  devtools.on("Runtime.executionContextCreated", ({ context: executionContext }) => {
    if (executionContext.origin === extensionOrigin && executionContext.auxData?.type === "isolated") {
      isolatedContext = executionContext.id;
    }
  });
  await devtools.send("Runtime.enable");
  const results = [];
  for (const mode of ["allow", "block", "handled"]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/?mode=${mode}`);
    await page.locator("#promptdeck-root").waitFor({ state: "attached" });
    if (isolatedContext === undefined) throw new Error("Missing PromptDeck isolated execution context");
    const instrumentation = await devtools.send("Runtime.evaluate", {
      contextId: isolatedContext,
      expression: `(() => {
        const root = document.documentElement;
        root.dataset.testCopies = "0";
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: { writeText: async (text) => {
            root.dataset.testCopies = String(Number(root.dataset.testCopies) + 1);
            root.dataset.testCopiedPrompt = String(text.includes("structured research brief"));
          } },
        });
        document.execCommand = () => false;
      })()`,
    });
    if (instrumentation.exceptionDetails) throw new Error("Could not isolate clipboard writes");
    const editor = page.getByRole("textbox", { name: "Synthetic draft" });
    const prefix = "Text before\n";
    const suffix = "\nText after";
    await editor.fill(prefix + suffix);
    await editor.evaluate((field, at) => field.setSelectionRange(at, at), prefix.length);
    await page.keyboard.type(";;paper");
    await page.locator(".pd-title").filter({ hasText: "Paper Reading Framework" }).waitFor();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.log.length >= 1);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const clipboard = await page.evaluate(() => ({
      writes: Number(document.documentElement.dataset.testCopies),
      copiedPrompt: document.documentElement.dataset.testCopiedPrompt === "true",
    }));
    const value = await editor.inputValue();
    results.push({
      mode,
      clipboard,
      events: await page.evaluate(() => window.log),
      commandRetained: value.includes(";;paper"),
      promptInserted: value.includes("structured research brief"),
      prefixRetained: value.startsWith(prefix),
      suffixRetained: value.endsWith(suffix),
    });
  }
  console.log(JSON.stringify({ evidenceType: "synthetic", results }, null, 2));
} finally {
  await context?.close();
  await new Promise((done) => server.close(done));
  await rm(profile, { recursive: true, force: true });
}
