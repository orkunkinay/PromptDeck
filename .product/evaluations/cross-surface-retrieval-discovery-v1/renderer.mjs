import { chromium } from "playwright-core";
import { readFile, writeFile } from "node:fs/promises";
const port = (await readFile("/tmp/pd-alias-debug-port", "utf8")).trim();
const endpoint = "http://127.0.0.1:" + port;
const targets = await (await fetch(endpoint + "/json/list")).json();
if (!targets.some((x) => x.title === "[Extension Development Host] PD-ALIAS-ISOLATED-0.txt" && x.url.startsWith("vscode-file://"))) throw Error("Unverified isolated endpoint");
const browser = await chromium.connectOverCDP(endpoint);
const cases = [];
for (let index = 0; index < 3; index++) {
  let stage;
  for (let n = 0; n < 100; n++) {
    stage = JSON.parse(await readFile("/tmp/pd-alias-native-stage.json", "utf8"));
    if (stage.index === index) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (stage.index !== index) throw Error("Stage not ready");
  const pages = browser.contexts().flatMap((c) => c.pages());
  let page;
  for (const p of pages) if (await p.title() === `[Extension Development Host] PD-ALIAS-ISOLATED-${index}.txt`) page = p;
  if (!page) throw Error("Unique target title mismatch");
  const input = page.locator(".quick-input-widget input").first();
  await input.waitFor({ state: "visible" });
  const before = await input.inputValue();
  await input.fill(stage.cue);
  await page.waitForTimeout(300);
  const actualQuery = await input.inputValue();
  const visibleWidget = await page.locator(".quick-input-widget").innerText();
  const rows = await page.locator(".quick-input-widget .monaco-list-row").allTextContents();
  await page.screenshot({ path: `/tmp/pd-alias-cdp-${index}.png` });
  await input.press("Enter");
  await page.waitForTimeout(150);
  const widgetRemains = await input.isVisible();
  if (widgetRemains) await input.press("Escape");
  cases.push({ index, cue: stage.cue, targetTitle: await page.title(), endpoint, actualQuery, before, visibleWidget, rows, widgetRemainsAfterEnter: widgetRemains });
  await writeFile("/tmp/pd-alias-native-ack-" + index, "observed");
}
await writeFile("/tmp/pd-alias-cdp-result.json", JSON.stringify({ classification: "actual isolated native VSCode renderer via loopbackCDP, not OSkeys", initialTargets: targets.map(({ id, title, url }) => ({ id, title, url })), cases }, null, 2));
console.log(JSON.stringify(cases, null, 2));
