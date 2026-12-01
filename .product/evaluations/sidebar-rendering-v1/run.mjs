import { chromium } from "playwright-core";
import { mkdtemp, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { makeLibrary } from "./fixtures.mjs";

const extension = resolve(process.argv[2] ?? "dist");
const output = resolve(process.argv[3] ?? "/tmp/promptdeck-sidebar-rendering.json");
const revision = process.env.PROMPTDECK_EVAL_COMMIT ?? "unrecorded";
const scenariosPath = new URL("./scenarios.json", import.meta.url);
const scenarios = JSON.parse(await readFile(scenariosPath, "utf8"));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const temporary = await mkdtemp(join(tmpdir(), "promptdeck-sidebar-rendering-"));
const result = {
  version: 1, evidenceType: "synthetic", measuredAt: new Date().toISOString(), sourceRevision: revision,
  scenariosSha256: hash(await readFile(scenariosPath)),
  fixturesSha256: hash(await readFile(new URL("./fixtures.mjs", import.meta.url))),
  method: scenarios.paintMethod,
  conditions: []
};
const nextPaint = (page) => page.evaluate(() => new Promise((done) =>
  requestAnimationFrame(() => requestAnimationFrame(done))));
let context;

try {
  for (const condition of scenarios.conditions) {
    const conditionResult = { ...condition, profiles: [] };
    const data = makeLibrary(condition.size, scenarios.minimumDefaultCharacters);
    const expectedIds = [...data].sort((left, right) => left.title.localeCompare(right.title)).map(({ id }) => id);
    for (let profileIndex = 0; profileIndex < condition.freshProfiles; profileIndex++) {
      const profilePath = join(temporary, "profile-" + result.conditions.length + "-" + profileIndex);
      context = await chromium.launchPersistentContext(profilePath, {
        headless: true, executablePath: process.env.PROMPTDECK_CHROMIUM ?? chromium.executablePath(),
        args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
        viewport: { width: condition.width, height: condition.height }
      });
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
      result.chromium = context.browser()?.version() ?? null;
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      await page.goto("chrome-extension://" + new URL(worker.url()).host + "/src/options/index.html");
      await page.getByLabel("Prompt title", { exact: true }).waitFor();
      await page.evaluate(async (prompts) => {
        await new Promise((done, reject) => {
          const opening = indexedDB.open("PromptDeckDB");
          opening.onerror = () => reject(opening.error);
          opening.onsuccess = () => {
            const database = opening.result;
            const transaction = database.transaction("prompts", "readwrite");
            const store = transaction.objectStore("prompts");
            store.clear();
            for (const prompt of prompts) store.put({ ...prompt, commandTokens: [prompt.command] });
            transaction.oncomplete = () => { database.close(); done(); };
            transaction.onerror = () => reject(transaction.error);
          };
        });
      }, data);
      await page.reload();
      await page.getByLabel("Prompt title", { exact: true }).waitFor();
      const search = page.getByRole("textbox", { name: "Search prompts", exact: true });
      const rows = page.locator(".pd-sidebar-prompts button");
      const waitRows = async (count) => {
        await page.waitForFunction((expected) =>
          document.querySelectorAll(".pd-sidebar-prompts button").length === expected, count);
        await nextPaint(page);
      };
      await waitRows(condition.size);
      const profile = { profileIndex, measurements: [], behavior: {} };
      for (let repeat = 0; repeat <= scenarios.warmRepeatsPerProfile; repeat++) {
        await search.fill(scenarios.missingQuery);
        await waitRows(0);
        const start = performance.now();
        await search.fill(scenarios.broadQuery);
        await waitRows(condition.size);
        profile.measurements.push({
          kind: repeat === 0 ? "fresh-broad-reveal" : "warm-broad-reveal",
          elapsedMs: +(performance.now() - start).toFixed(3), rowCount: await rows.count()
        });
      }
      await search.fill(scenarios.missingQuery);
      await waitRows(0);
      const emptyStart = performance.now();
      await search.fill("");
      await waitRows(condition.size);
      profile.measurements.push({
        kind: "empty-query-reveal", elapsedMs: +(performance.now() - emptyStart).toFixed(3),
        rowCount: await rows.count()
      });

      const ids = await rows.evaluateAll((buttons) => buttons.map((button) =>
        button.querySelector("div.mt-1").textContent.trim().replace(/^\//, "")));
      profile.behavior.fullOrder = JSON.stringify(ids) === JSON.stringify(expectedIds);
      profile.behavior.rowCount = ids.length;
      const geometry = () => page.locator(".pd-sidebar-prompts").evaluate((list) => {
        const button = list.querySelector("button");
        const style = getComputedStyle(button);
        const box = button.getBoundingClientRect();
        const number = (value) => Number.parseFloat(value) || 0;
        return {
          scrollHeight: list.scrollHeight, clientHeight: list.clientHeight, scrollTop: list.scrollTop,
          firstRowWidth: box.width, firstRowHeight: box.height,
          paddingBlock: number(style.paddingTop) + number(style.paddingBottom),
          borderBlock: number(style.borderTopWidth) + number(style.borderBottomWidth),
          firstContentHeight: box.height - number(style.paddingTop) - number(style.paddingBottom) -
            number(style.borderTopWidth) - number(style.borderBottomWidth),
          horizontalPageOverflow: document.documentElement.scrollWidth > innerWidth
        };
      });
      profile.geometryBeforeScroll = await geometry();
      await rows.nth(0).focus();
      await page.keyboard.press("Tab");
      profile.behavior.forwardTab = await rows.nth(1).evaluate((row) => row === document.activeElement);
      await page.keyboard.press("Shift+Tab");
      profile.behavior.reverseTab = await rows.nth(0).evaluate((row) => row === document.activeElement);
      const farIndex = condition.size - 1;
      await rows.nth(farIndex - 1).focus();
      await page.keyboard.press("Tab");
      await nextPaint(page);
      profile.behavior.farTab = await rows.nth(farIndex).evaluate((row) => row === document.activeElement);
      profile.behavior.lastAccessibleName = (await rows.nth(farIndex).ariaSnapshot()).split("\n")[0];
      await page.keyboard.press("Enter");
      await page.waitForFunction((expected) =>
        document.querySelector('[aria-label="Prompt title"]')?.value === expected,
        data.find(({ id }) => id === expectedIds[farIndex]).title);
      profile.behavior.keyboardSelection = true;
      const selected = rows.nth(farIndex);
      profile.behavior.selectedAttribute = await selected.getAttribute("aria-current");
      await selected.scrollIntoViewIfNeeded();
      await nextPaint(page);
      profile.geometryAfterScroll = await geometry();
      const scrollBox = await page.locator(".pd-sidebar-prompts").boundingBox();
      const lastBox = await selected.boundingBox();
      profile.behavior.tailVisible = Boolean(scrollBox && lastBox &&
        lastBox.y + lastBox.height >= scrollBox.y && lastBox.y <= scrollBox.y + scrollBox.height);
      profile.behavior.selectedContent = await page.getByRole("textbox", { name: "Prompt content", exact: true }).inputValue();
      if (profileIndex === 0) {
        const screenshotDirectory = output.replace(/\.json$/, "") + "-screenshots";
        await mkdir(screenshotDirectory, { recursive: true });
        profile.screenshot = join(screenshotDirectory, condition.size + "-" + condition.width + "-" + condition.height + ".png");
        await page.screenshot({ path: profile.screenshot });
      }
      conditionResult.profiles.push(profile);
      await context.close();
      context = undefined;
    }
    result.conditions.push(conditionResult);
  }
  await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({
    output,
    conditions: result.conditions.map((condition) => ({
      size: condition.size, viewport: [condition.width, condition.height],
      fresh: condition.profiles.map((profile) => profile.measurements[0].elapsedMs),
      warm: condition.profiles.flatMap((profile) => profile.measurements.filter(({ kind }) => kind === "warm-broad-reveal").map(({ elapsedMs }) => elapsedMs))
    }))
  }, null, 2));
} finally {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
}
