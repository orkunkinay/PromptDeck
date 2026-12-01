import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "node:http";

const { chromium } = await import(
  pathToFileURL(resolve("node_modules/playwright-core/index.mjs"))
);
const [source, revision] = (
  await readFile("/tmp/promptdeck-protected-revised-path", "utf8")
)
  .trim()
  .split("\n");
const extension = join(source, "dist");
const profile = await mkdtemp(
  join(tmpdir(), "pd-shadow-credential-independent-"),
);
const html = `<!doctype html><div id="shell"></div><button id="outside">Outside</button><script>
const root = document.getElementById("shell").attachShadow({mode:"open"});
root.innerHTML = '<input id="draft" aria-label="Ordinary draft"><input id="secret" type="password" aria-label="Synthetic secret"><button id="end">End</button>';
window.trace = [];
root.addEventListener("keydown", event => {
  trace.push({field: event.target.id, key: event.key, ctrl: event.ctrlKey, prevented: event.defaultPrevented});
  if (event.key === "F8") root.getElementById("secret").focus();
  if (event.key === "F9") root.getElementById("draft").focus();
  if (event.ctrlKey && event.key.toLowerCase() === "k") event.preventDefault();
});
window.focusInside = id => root.getElementById(id).focus();
window.fieldValue = id => root.getElementById(id).value;
window.insideActive = () => root.activeElement?.id;
</script>`;
const server = createServer((req, res) => {
  res.setHeader("content-type", "text/html");
  res.end(html);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let context;
const records = [];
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
  const extensionOrigin = "chrome-extension://" + new URL(worker.url()).host;
  const manager = await context.newPage();
  await manager.goto(extensionOrigin + "/src/options/index.html");
  await manager.getByLabel("Prompt title", { exact: true }).waitFor();
  const page = await context.newPage();
  page.setDefaultTimeout(5000);

  const cdp = await context.newCDPSession(page);
  let isolatedId;
  cdp.on("Runtime.executionContextCreated", ({ context }) => {
    if (
      context.origin === extensionOrigin &&
      context.auxData?.type === "isolated"
    )
      isolatedId = context.id;
  });
  await cdp.send("Runtime.enable");

  for (const transition of ["programmatic", "host keyboard F8"]) {
    isolatedId = undefined;
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.locator("#promptdeck-root").waitFor({ state: "attached" });
    assert.ok(isolatedId);
    await cdp.send("Runtime.evaluate", {
      contextId: isolatedId,
      expression: `(() => {
        document.documentElement.dataset.copyAttempts = "0";
        Object.defineProperty(navigator, "clipboard", {configurable:true,value:{writeText:async() => {
          document.documentElement.dataset.copyAttempts = String(+document.documentElement.dataset.copyAttempts + 1);
        }}});
      })()`,
    });
    await page.evaluate(() => window.focusInside("draft"));
    await page.keyboard.type(";;paper");
    await page.locator(".pd-root").waitFor({ state: "visible" });
    const ordinaryTitle = await page.locator(".pd-title").textContent();

    if (transition === "programmatic")
      await page.evaluate(() => window.focusInside("secret"));
    else await page.keyboard.press("F8");

    await page.waitForTimeout(60);
    const noStalePanelBeforeTyping = !(await page
      .locator(".pd-root")
      .isVisible());
    const focusedSecret = await page.evaluate(() => window.insideActive());
    await page.keyboard.type(";;synthetic-secret");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    const protectedObservation = await page.evaluate(() => ({
      active: window.insideActive(),
      value: window.fieldValue("secret"),
      keys: window.trace.filter(
        (event) =>
          event.field === "secret" &&
          (["Enter", "Escape"].includes(event.key) ||
            (event.ctrl && event.key.toLowerCase() === "k")),
      ),
      copies: +document.documentElement.dataset.copyAttempts,
    }));
    const protectedKeysReleased =
      protectedObservation.keys.length === 3 &&
      protectedObservation.keys.every((event) => !event.prevented);
    const credentialHidden = !(await page.locator(".pd-root").isVisible());

    if (transition === "programmatic")
      await page.evaluate(() => window.focusInside("draft"));
    else await page.keyboard.press("F9");
    await page.locator("#draft").fill("");
    await page.keyboard.type(";;paper");
    await page.locator(".pd-root").waitFor({ state: "visible" });
    const reentryTitle = await page.locator(".pd-title").textContent();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(100);
    const reentry = await page.evaluate(() => ({
      text: window.fieldValue("draft"),
      secret: window.fieldValue("secret"),
      copies: +document.documentElement.dataset.copyAttempts,
    }));
    const ordinaryInsertionWorks =
      reentry.text.includes("structured research brief") &&
      !reentry.text.includes(";;paper");

    records.push({
      transition,
      noStalePanelBeforeTyping,
      focusedSecret,
      protectedKeysReleased,
      credentialHidden,
      ordinaryTitle,
      reentryTitle,
      ordinaryInsertionWorks,
      protectedObservation,
      reentry,
      passed:
        noStalePanelBeforeTyping &&
        focusedSecret === "secret" &&
        protectedKeysReleased &&
        credentialHidden &&
        protectedObservation.value === ";;synthetic-secret" &&
        reentry.secret === ";;synthetic-secret" &&
        ordinaryInsertionWorks &&
        ordinaryTitle === reentryTitle &&
        reentry.copies === 0,
    });
  }
  const result = {
    evidenceType: "synthetic",
    revision,
    extension,
    browser: await context.browser()?.version(),
    passed: records.filter((record) => record.passed).length,
    total: records.length,
    records,
  };
  await writeFile(
    "/tmp/pd-shadow-credential-independent-result.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  await context?.close();
  await new Promise((resolve) => server.close(resolve));
  await rm(profile, { recursive: true, force: true });
}
