import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const extension = resolve(process.argv[2]);
const revision = process.argv[3] || null;
const profile = await mkdtemp(
  resolve(tmpdir(), "promptdeck-clipboard-outcome-"),
);
const server = createServer((_request, response) => {
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(`<textarea aria-label="Synthetic draft"></textarea>
    <script>
      document.querySelector("textarea").addEventListener("beforeinput", (event) => {
        if (!event.isTrusted && new URLSearchParams(location.search).get("action") === "fallback") {
          event.preventDefault();
        }
      });
    </script>`);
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
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const origin = `chrome-extension://${new URL(worker.url()).host}`;
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const devtools = await context.newCDPSession(page);
  let isolated;
  devtools.on("Runtime.executionContextsCleared", () => {
    isolated = undefined;
  });
  devtools.on("Runtime.executionContextCreated", ({ context }) => {
    if (context.origin === origin && context.auxData?.type === "isolated")
      isolated = context.id;
  });
  await devtools.send("Runtime.enable");
  const observe = () =>
    page.evaluate(() => {
      const field = document.querySelector("textarea");
      const root = document
        .getElementById("promptdeck-root")
        .shadowRoot.querySelector(".pd-root");
      const signals = document.documentElement.dataset;
      return {
        visible: !root.hidden,
        title: root.querySelector(".pd-title").textContent,
        value: field.value,
        focused: document.activeElement === field,
        calls: +signals.copyWrites,
        failures: +signals.copyFailures,
        writes: +signals.copySuccesses,
        legacyCalls: +signals.legacyCalls,
        usages: +signals.usageCalls,
        unhandled: +signals.uncaughtCopyErrors,
      };
    });
  const command = "first\n;;paper\nlast";
  const results = [];
  for (const action of ["explicit", "fallback"]) {
    for (const outcome of ["unavailable", "denied", "allowed"]) {
      await page.goto(
        `http://127.0.0.1:${server.address().port}/?action=${action}`,
      );
      await page.locator("#promptdeck-root").waitFor({ state: "attached" });
      if (isolated === undefined)
        throw new Error("Missing isolated content script");
      const instrument = await devtools.send("Runtime.evaluate", {
        contextId: isolated,
        expression: `(() => {
          const d = document.documentElement.dataset;
          Object.assign(d, {copyWrites:0,copyFailures:0,copySuccesses:0,legacyCalls:0,usageCalls:0,uncaughtCopyErrors:0,allowCopy:${outcome === "allowed"}});
          const mock = {writeText: async (text) => {
            d.copyWrites = Number(d.copyWrites) + 1;
            if (d.allowCopy !== "true") {
              d.copyFailures = Number(d.copyFailures) + 1;
              throw new DOMException("Synthetic permission failure", "NotAllowedError");
            }
            if (text.includes("structured research brief")) d.copySuccesses = Number(d.copySuccesses) + 1;
          }};
          window.mockClipboard = () => Object.defineProperty(navigator, "clipboard", {configurable:true,value:mock});
          if (${outcome === "unavailable"}) Object.defineProperty(navigator,"clipboard",{configurable:true,value:undefined});
          else window.mockClipboard();
          document.execCommand = (name) => {
            if (name === "copy") d.legacyCalls = Number(d.legacyCalls) + 1;
            return false;
          };
          window.addEventListener("unhandledrejection", () => {d.uncaughtCopyErrors = Number(d.uncaughtCopyErrors) + 1;});
          const actualSend = chrome.runtime.sendMessage.bind(chrome.runtime);
          chrome.runtime.sendMessage = (message, callback) => {
            if (message.type === "PROMPTS_RECORD_USAGE") d.usageCalls = Number(d.usageCalls) + 1;
            return actualSend(message, callback);
          };
        })()`,
      });
      if (instrument.exceptionDetails)
        throw new Error("Clipboard instrumentation failed");
      const field = page.getByRole("textbox", { name: "Synthetic draft" });
      await field.fill("first\n\nlast");
      await field.evaluate((input) => input.setSelectionRange(6, 6));
      await page.keyboard.type(";;paper");
      await page
        .locator(".pd-title")
        .filter({ hasText: "Paper Reading Framework" })
        .waitFor();
      const keys = action === "explicit" ? "Control+Enter" : "Enter";
      await page.keyboard.press(keys);
      await page.waitForTimeout(130);
      const initial = await observe();
      const expectedSuccess = outcome === "allowed";
      const successValue = action === "explicit" ? "first\n\nlast" : command;
      const initialPass = expectedSuccess
        ? initial.value === successValue &&
          initial.writes === 1 &&
          initial.usages === 1 &&
          initial.focused &&
          (action === "explicit"
            ? !initial.visible
            : initial.visible && /copied/i.test(initial.title))
        : initial.value === command &&
          initial.visible &&
          initial.focused &&
          /couldn.t copy|could not copy|clipboard unavailable|copy failed/i.test(
            initial.title,
          ) &&
          initial.writes === 0 &&
          initial.usages === 0 &&
          initial.unhandled === 0;
      let retry = null;
      let retryPass = null;
      if (!expectedSuccess) {
        await devtools.send("Runtime.evaluate", {
          contextId: isolated,
          expression:
            'window.mockClipboard(); document.documentElement.dataset.allowCopy = "true"',
        });
        await page.keyboard.press(keys);
        await page.waitForTimeout(130);
        retry = await observe();
        retryPass =
          retry.value === successValue &&
          retry.writes === 1 &&
          retry.usages === 1 &&
          retry.focused;
      }
      results.push({
        action,
        outcome,
        passed: initialPass && retryPass !== false,
        initialPass,
        retryPass,
        initial,
        retry,
      });
    }
  }
  console.log(
    JSON.stringify(
      {
        evidenceType: "synthetic",
        revision,
        passed: results.filter(({ passed }) => passed).length,
        total: results.length,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  await context?.close();
  await new Promise((done) => server.close(done));
  await rm(profile, { recursive: true, force: true });
}
