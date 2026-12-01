import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(
  pathToFileURL(resolve("node_modules/playwright-core/index.mjs"))
);
const extension = resolve(process.argv[2]);
const profile = await mkdtemp(
  resolve(tmpdir(), "promptdeck-protected-fields-"),
);
const fixture = `<!doctype html>
  <input id="standard" type="text" aria-label="Ordinary synthetic field">
  <input id="masked" type="password" aria-label="Synthetic masked field">
  <input id="revealed" type="text" autocomplete="current-password" aria-label="Synthetic revealed field">
  <input id="code" type="text" autocomplete="one-time-code" aria-label="Synthetic code field">
  <div id="open"></div>
  <div id="closed"></div>
  <script>
    const shadowFields = new Map();
    for (const mode of ["open", "closed"]) {
      const field = document.createElement("input");
      field.type = "password";
      field.setAttribute("aria-label", "Synthetic shadow field");
      document.getElementById(mode).attachShadow({mode}).append(field);
      shadowFields.set(mode, field);
    }
    window.focusSyntheticField = (id) => (shadowFields.get(id) ?? document.getElementById(id)).focus();
    window.syntheticFieldUnchanged = (id) => (shadowFields.get(id) ?? document.getElementById(id)).value === ";;paper";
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
  for (const field of [
    "standard",
    "masked",
    "revealed",
    "code",
    "open",
    "closed",
  ]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator("#promptdeck-root").waitFor({ state: "attached" });
    await page.evaluate((id) => window.focusSyntheticField(id), field);
    await page.keyboard.type(";;paper");
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    results.push({
      field,
      paletteVisible: await page.locator(".pd-root").isVisible(),
      triggerTextRetained: await page.evaluate(
        (id) => window.syntheticFieldUnchanged(id),
        field,
      ),
    });
  }
  console.log(JSON.stringify({ evidenceType: "synthetic", results }, null, 2));
} finally {
  await context?.close();
  await new Promise((done) => server.close(done));
  await rm(profile, { recursive: true, force: true });
}
