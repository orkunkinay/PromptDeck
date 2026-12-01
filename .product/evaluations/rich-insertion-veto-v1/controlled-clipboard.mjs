import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const extension = resolve(process.argv[2]);
const output = process.argv[3];
const profile = await mkdtemp(resolve(tmpdir(), "promptdeck-rich-veto-"));
const fixture = `
  <div contenteditable="true" role="textbox" aria-label="Synthetic draft" style="white-space:pre-wrap"></div>
  <script>
    window.log = [];
    window.inputs = 0;
    window.mutations = 0;
    const field = document.querySelector('[role="textbox"]');
    if (new URLSearchParams(location.search).get("editor") === "rich") field.className = "ProseMirror";
    new MutationObserver((records) => window.mutations += records.length).observe(field, { childList: true, characterData: true, subtree: true });
    field.addEventListener("input", (event) => { if (!event.isTrusted) window.inputs += 1; });
    field.addEventListener("beforeinput", (event) => {
      if (event.isTrusted || !(event.data?.includes("structured research brief") || event.data === "")) return;
      const mode = new URLSearchParams(location.search).get("mode");
      if (mode !== "allow") event.preventDefault();
      if (mode === "handled") {
        field.textContent = field.textContent.replace(";;paper", event.data);
        field.dispatchEvent(new InputEvent("input", { bubbles: true, data: event.data, inputType: "insertText" }));
      }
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
    if (executionContext.origin === extensionOrigin && executionContext.auxData?.type === "isolated") isolatedContext = executionContext.id;
  });
  await devtools.send("Runtime.enable");
  const results = [];
  for (const editorKind of ["generic", "rich"]) {
    for (const [mode, action] of [["allow", "insert"], ["block", "insert"], ["handled", "insert"], ["block", "copy"]]) {
      await page.goto(`http://127.0.0.1:${server.address().port}/?mode=${mode}&editor=${editorKind}`);
      await page.locator("#promptdeck-root").waitFor({ state: "attached" });
      if (isolatedContext === undefined) throw new Error("Missing PromptDeck execution context");
      const instrumentation = await devtools.send("Runtime.evaluate", {
        contextId: isolatedContext,
        expression: `(() => {
          const root = document.documentElement;
          root.dataset.testCopies = "0";
          root.dataset.testInsertCalls = "0";
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: { writeText: async (text) => {
              root.dataset.testCopies = String(Number(root.dataset.testCopies) + 1);
              root.dataset.testCopiedPrompt = String(text.includes("structured research brief"));
            } },
          });
          const nativeExec = document.execCommand.bind(document);
          document.execCommand = (command, ...args) => {
            if (command === "copy") return false;
            if (command === "insertText") root.dataset.testInsertCalls = String(Number(root.dataset.testInsertCalls) + 1);
            return nativeExec(command, ...args);
          };
        })()`,
      });
      if (instrumentation.exceptionDetails) throw new Error("Could not isolate clipboard");
      const editor = page.getByRole("textbox", { name: "Synthetic draft" });
      const prefix = "Text before ";
      const suffix = " text after";
      await editor.fill(prefix + suffix);
      await editor.evaluate((field, at) => {
        const range = document.createRange();
        range.setStart(field.firstChild, at);
        range.collapse(true);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }, prefix.length);
      await page.keyboard.type(";;paper");
      await page.locator(".pd-title").filter({ hasText: "Paper Reading Framework" }).waitFor();
      const selection = () => editor.evaluate((field) => {
        const current = getSelection();
        if (!current?.anchorNode || !current.focusNode) return { anchor: null, focus: null };
        if (!field.contains(current.anchorNode) || !field.contains(current.focusNode)) return { anchor: "outside", focus: "outside" };
        const offset = (node, at) => {
          const range = document.createRange();
          range.selectNodeContents(field);
          range.setEnd(node, at);
          return range.toString().length;
        };
        return { anchor: offset(current.anchorNode, current.anchorOffset), focus: offset(current.focusNode, current.focusOffset) };
      });
      const beforeSelection = await selection();
      await page.evaluate(() => { window.inputs = 0; window.mutations = 0; });
      await page.keyboard.press(action === "copy" ? "Control+Enter" : "Enter");
      await page.waitForFunction(() => window.log.length === 1);
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const text = await editor.innerText();
      const state = await page.evaluate(() => ({
        copies: Number(document.documentElement.dataset.testCopies),
        copiedPrompt: document.documentElement.dataset.testCopiedPrompt === "true",
        insertCalls: Number(document.documentElement.dataset.testInsertCalls),
        inputEvents: window.inputs, mutations: window.mutations, beforeInputs: window.log,
      }));
      const afterSelection = await selection();
      const blocked = mode === "block";
      const passed = text.startsWith(prefix) && text.endsWith(suffix) && state.beforeInputs.length === 1 &&
        (blocked
          ? text === prefix + ";;paper" + suffix && state.copies === 1 && state.copiedPrompt && state.insertCalls === 0 && state.inputEvents === 0 && state.mutations === 0 && JSON.stringify(beforeSelection) === JSON.stringify(afterSelection)
          : !text.includes(";;paper") && text.includes("structured research brief") && state.copies === 0 && (mode !== "handled" || (state.insertCalls === 0 && state.inputEvents === 1)));
      results.push({ editorKind, mode, action, beforeSelection, afterSelection, commandRetained: text.includes(";;paper"), promptInserted: text.includes("structured research brief"), state, passed });
    }
  }
  const result = { evidenceType: "synthetic", passed: results.filter((entry) => entry.passed).length, total: results.length, results };
  if (output) await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
} finally {
  await context?.close();
  await new Promise((done) => server.close(done));
  await rm(profile, { recursive: true, force: true });
}
