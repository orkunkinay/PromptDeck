import { createServer } from "node:http";
import { mkdtemp, rm, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
const [
  extensionArgument,
  revision,
  outputPrefix = "/tmp/pd-027-candidate-native",
] = process.argv.slice(2);
const extension = resolve(extensionArgument);
const source = resolve(extension, "..");
const title = "PD-027-CANDIDATE-NATIVE-EXCLUSIVE";
const server = createServer((req, res) =>
  res.end(
    `<title>${title}</title><h1>${title}</h1><button autofocus id="target">Shortcut test target</button><input aria-label="Host search"><textarea aria-label="Host draft">Preserve local synthetic draft</textarea><script>window.hostKeys=[];document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){hostKeys.push({prevented:e.defaultPrevented,active:document.activeElement.tagName});if(!e.defaultPrevented){e.preventDefault();document.querySelector('input').focus();}}});</script>`,
  ),
);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = await mkdtemp(resolve(tmpdir(), "pd027-candidate-native-"));
let context;
await rm(outputPrefix + "-stop", { force: true });
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: false,
    executablePath: chromium.executablePath(),
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  await worker.evaluate(() => {
    globalThis.native027Events = [];
    chrome.commands.onCommand.addListener((command) =>
      globalThis.native027Events.push({ command, time: Date.now() }),
    );
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.bringToFront();
  console.log(
    JSON.stringify({
      ready: true,
      title,
      profile,
      source,
      revision,
      executable: chromium.executablePath(),
      url: page.url(),
    }),
  );
  for (let n = 0; n < 300; n++) {
    await new Promise((r) => setTimeout(r, 1000));
    const report = {
      evidenceType: "synthetic-native-CUA",
      title,
      profile,
      source,
      revision,
      commands: await worker.evaluate(() => chrome.commands.getAll()),
      events: await worker.evaluate(() => globalThis.native027Events),
      hostKeys: await page.evaluate(() => window.hostKeys),
      draft: await page.locator("textarea").inputValue(),
      active: await page.evaluate(
        () =>
          document.activeElement.getAttribute("aria-label") ||
          document.activeElement.id,
      ),
      pages: context.pages().map((p) => p.url()),
    };
    await writeFile(
      outputPrefix + "-live.json",
      JSON.stringify(report, null, 2),
    );
    try {
      await access(outputPrefix + "-stop");
      break;
    } catch {}
  }
} finally {
  await context?.close();
  await new Promise((r) => server.close(r));
  await rm(profile, { recursive: true, force: true });
}
