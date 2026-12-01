import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { mkdtemp, rm, readFile, writeFile, readdir, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
const [distArg, revision, output, screenshotArg] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs DIST FULL_REVISION OUTPUT_JSON [SCREENSHOT_DIR]");
const dist = resolve(distArg);
const probeBytes = await readFile(fileURLToPath(import.meta.url));
const directory = screenshotArg ? resolve(screenshotArg) : await mkdtemp(resolve(tmpdir(), "pd-o37-header-"));
await mkdir(directory, { recursive: true });
const profile = await mkdtemp(resolve(tmpdir(), "pd-o37-profile-"));
let context;
const results = [];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`, page = await context.newPage();
  page.setDefaultTimeout(5e3);
  await page.goto(url);
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  const send = async (message) => {
    const response = await page.evaluate((message2) => chrome.runtime.sendMessage(message2), message);
    if (!response.ok) throw Error(response.error);
    return response.data;
  };
  const seed = (await send({ type: "PROMPTS_LIST" }))[0];
  const fixture = (id, title) => ({ ...seed, id, title: title.slice(0, 30), command: "/" + id, aliases: [], tags: [], body: "Saved synthetic prompt body.", variables: {}, variants: [], defaultVersionId: "v1", versions: [{ ...seed.versions[0], id: "v1", promptId: id, content: "Saved synthetic prompt body.", isDefault: true }], usageCount: 0, useCount: 0, hostUseStats: {} });
  const main = fixture("header-main", "Summarise customer research notes"), owner = fixture("header-owner", "Review detailed customer research evidence before drafting the product strategy");
  const capture = async (width, state) => {
    await page.locator("main header").scrollIntoViewIfNeeded();
    await pause(80);
    const screenshot = resolve(directory, `${width}-${state}.png`);
    await page.screenshot({ path: screenshot });
    const geometry = await page.evaluate(() => {
      const title = document.querySelector('[aria-label="Prompt title"]'), header = title.closest("header"), pane = document.querySelector(".pd-main-pane"), manager = document.querySelector(".pd-manager");
      const viewport = { width: innerWidth, height: innerHeight };
      const rect = (e) => {
        const b = e.getBoundingClientRect();
        return { x: b.x, y: b.y, width: b.width, height: b.height, right: b.right, bottom: b.bottom };
      };
      const within = (b) => b.x >= 0 && b.y >= 0 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5;
      const item = (e) => {
        const b = rect(e), style = getComputedStyle(e), center = { x: b.x + b.width / 2, y: b.y + b.height / 2 }, hit = document.elementFromPoint(center.x, center.y);
        return { tag: e.tagName, text: e.textContent.trim(), rect: b, withinViewport: within(b), cssVisible: style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0, disabled: e.disabled ?? null, centerHit: hit === e || e.contains(hit), scrollWidth: e.scrollWidth, clientWidth: e.clientWidth, scrollLeft: e.scrollLeft };
      };
      const context2 = document.createElement("canvas").getContext("2d");
      const titleStyle = getComputedStyle(title);
      context2.font = titleStyle.fontStyle + " " + titleStyle.fontWeight + " " + titleStyle.fontSize + " " + titleStyle.fontFamily;
      const buttons = [...header.querySelectorAll("button")].map(item), status = header.lastElementChild.querySelector("span"), titleRect = rect(title);
      return { viewport, title: { ...item(title), value: title.value, textWidth: context2.measureText(title.value).width, font: context2.font, computedFont: { size: titleStyle.fontSize, family: titleStyle.fontFamily, weight: titleStyle.fontWeight }, selection: [title.selectionStart, title.selectionEnd], focused: document.activeElement === title }, header: item(header), actions: item(header.lastElementChild), status: status ? item(status) : null, buttons, pane: item(pane), manager: item(manager), document: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth, bodyScrollWidth: document.body.scrollWidth }, titleActionHorizontalOverlap: Math.max(0, Math.min(titleRect.right, rect(header.lastElementChild).right) - Math.max(titleRect.x, rect(header.lastElementChild).x)), activeElement: { tag: document.activeElement?.tagName, label: document.activeElement?.getAttribute("aria-label"), text: document.activeElement?.textContent?.trim() }, visibleText: header.innerText };
    });
    const keyboard = [];
    await page.getByLabel("Prompt title", { exact: true }).focus();
    for (let step = 0; step < 2; step++) {
      await page.keyboard.press("Tab");
      keyboard.push(await page.evaluate(() => {
        const e = document.activeElement, b = e.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        return { tag: e.tagName, text: e.textContent.trim(), label: e.getAttribute("aria-label"), rect: { x: b.x, y: b.y, width: b.width, height: b.height, right: b.right, bottom: b.bottom }, withinViewport: b.x >= 0 && b.y >= 0 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5, centerHit: hit === e || e.contains(hit), paneScrollLeft: document.querySelector(".pd-main-pane").scrollLeft, managerScrollLeft: document.querySelector(".pd-manager").scrollLeft };
      }));
    }
    return { width, state, screenshot, geometry, keyboard, saved: await send({ type: "PROMPTS_LIST" }) };
  };
  for (const width of [1280, 640, 375]) for (const state of ["clean", "dirty", "staged", "collision"]) {
    await page.setViewportSize({ width: width === 375 && state === "collision" ? 1280 : width, height: 900 });
    await send({ type: "PROMPTS_REPLACE_ALL", prompts: [main, owner] });
    await page.reload();
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    await page.getByRole("button", { name: main.title + " " + main.command, exact: true }).click();
    await pause(250);
    if (state === "dirty") await page.getByLabel("Prompt content", { exact: true }).fill("Unsaved synthetic body.");
    if (["staged", "collision"].includes(state)) {
      await page.getByRole("button", { name: "New prompt", exact: true }).click();
      await pause(150);
    }
    if (state === "collision") {
      await page.getByLabel("Prompt title", { exact: true }).fill("Customer research outline");
      await page.getByLabel("Command", { exact: true }).fill("/header-owner");
      await page.getByLabel("Prompt content", { exact: true }).fill("New draft must remain after collision.");
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await page.locator("main header").getByText(/Command collision with/).waitFor();
    }
    if (width === 375 && state === "collision") {
      await page.setViewportSize({ width, height: 900 });
      await pause(150);
    }
    results.push({ ...await capture(width, state), setupCondition: width === 375 && state === "collision" ? "Real collision prepared at1280 then resized to375 because375 staged title blocks native fill." : "Direct at target width." });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, directory, results }, null, 2) + "\n");
  }
  const artifacts = await Promise.all(["manifest.json", "background/index.js", "content/index.js", ...(await readdir(resolve(dist, "assets"))).filter((n) => /^options-.*\.js$/.test(n)).map((n) => "assets/" + n)].map(async (path) => ({ path, sha256: createHash("sha256").update(await readFile(resolve(dist, path))).digest("hex") })));
  const report = { revision, dist, directory, runnerSha256: createHash("sha256").update(probeBytes).digest("hex"), evidenceType: "synthetic-actual-manager-header-discovery", browser: context.browser()?.version(), node: process.version, artifacts, results };
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ directory, observations: results.map((r) => ({ width: r.width, state: r.state, titleWidth: r.geometry.title.rect.width, titleTextWidth: r.geometry.title.textWidth, headerWidth: r.geometry.header.rect.width, status: r.geometry.status?.text, statusWidth: r.geometry.status?.rect.width, buttons: r.geometry.buttons.map((b) => ({ text: b.text, within: b.withinViewport, centerHit: b.centerHit })), documentOverflow: r.geometry.document.scrollWidth - r.geometry.document.clientWidth, paneOverflow: r.geometry.pane.scrollWidth - r.geometry.pane.clientWidth })) }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
