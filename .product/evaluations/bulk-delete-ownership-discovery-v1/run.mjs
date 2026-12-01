import { chromium } from "playwright-core";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
const [sourceArg, revision, output = "/tmp/pd-o36-discovery.json", actionName = "Delete all data"] = process.argv.slice(2);
if (!sourceArg || !revision) throw Error("Usage: node run.mjs <dist> <revision> [output-json] [exact-button-name]");
const source = resolve(sourceArg);
const profile = await mkdtemp(resolve(tmpdir(), "pd-o36-profile-"));
let context;
const report = { evidenceType: "synthetic-actual-manager-held-runtime-race", source, revision, cases: [] };
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${source}`, `--load-extension=${source}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const a = await context.newPage();
  a.setDefaultTimeout(5e3);
  await a.goto(url);
  await a.getByLabel("Prompt title", { exact: true }).waitFor();
  const runtime = (page, message) => page.evaluate(async (m) => {
    const r = await chrome.runtime.sendMessage(m);
    if (!r.ok) throw Error(r.error);
    return r.data;
  }, message);
  const state = () => runtime(a, { type: "PROMPTS_LIST" });
  const seed = (await state())[0];
  const fixture = { ...seed, id: "bulk-fixture", title: "Bulk deletion fixture", command: "/bulk-fixture", aliases: [], tags: [], variants: [], variables: {}, body: "ORIGINAL SAVED BODY", versions: [{ ...seed.versions[0], id: "v1", promptId: "bulk-fixture", content: "ORIGINAL SAVED BODY", isDefault: true }], defaultVersionId: "v1", usageCount: 0, useCount: 0 };
  async function prepare() {
    await runtime(a, { type: "PROMPTS_REPLACE_ALL", prompts: [fixture] });
    await a.reload();
    await a.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]')?.value === "Bulk deletion fixture");
  }
  async function hold() {
    await a.evaluate(() => {
      const original = chrome.runtime.sendMessage.bind(chrome.runtime);
      window.bulkProbe = { held: 0, requests: [], release: null };
      chrome.runtime.sendMessage = (message, ...args) => {
        if (message.type === "PROMPTS_REPLACE_ALL" && message.prompts.length === 0) {
          bulkProbe.requests.push(structuredClone(message));
          bulkProbe.held++;
          if (typeof args.at(-1) === "function") {
            bulkProbe.release = () => original(message, ...args);
            return;
          }
          return new Promise((resolve2) => {
            bulkProbe.release = () => resolve2(original(message, ...args));
          });
        }
        return original(message, ...args);
      };
    });
  }
  async function confirm(accept) {
    let observed;
    a.once("dialog", async (dialog) => {
      observed = { type: dialog.type(), message: dialog.message() };
      await (accept ? dialog.accept() : dialog.dismiss());
    });
    await a.getByRole("button", { name: actionName, exact: true }).click();
    return observed;
  }
  const ui = async () => ({ title: await a.getByLabel("Prompt title", { exact: true }).count() ? await a.getByLabel("Prompt title", { exact: true }).inputValue() : null, body: await a.getByLabel("Prompt content", { exact: true }).count() ? await a.getByLabel("Prompt content", { exact: true }).inputValue() : null, text: await a.locator("body").innerText() });
  await prepare();
  await hold();
  const beforeCancel = await state();
  const cancel = await confirm(false);
  await a.waitForTimeout(100);
  report.cases.push({ name: "cancel-control", dialog: cancel, before: beforeCancel, after: await state(), probe: await a.evaluate(() => ({ held: bulkProbe.held, requests: bulkProbe.requests })) });
  await prepare();
  await hold();
  const uncontendedBefore = await state();
  const positiveDialog = await confirm(true);
  await a.waitForFunction(() => bulkProbe.held === 1);
  const beforePositiveRelease = await state();
  await a.evaluate(() => bulkProbe.release());
  await a.waitForTimeout(300);
  report.cases.push({ name: "uncontended-positive", dialog: positiveDialog, before: uncontendedBefore, whileHeld: beforePositiveRelease, after: await state(), ui: await ui(), probe: await a.evaluate(() => ({ held: bulkProbe.held, requests: bulkProbe.requests })) });
  await prepare();
  await hold();
  const raceDialog = await confirm(true);
  await a.waitForFunction(() => bulkProbe.held === 1);
  const confirmedSet = await state();
  const b = await context.newPage();
  b.setDefaultTimeout(5e3);
  await b.goto(url);
  await b.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]')?.value === "Bulk deletion fixture");
  await b.getByRole("button", { name: "New prompt", exact: true }).click();
  await b.getByLabel("Prompt title", { exact: true }).fill("B saved after confirmation");
  await b.getByLabel("Prompt content", { exact: true }).fill("B NEW SAVED BODY AFTER CONFIRMATION");
  await b.getByRole("button", { name: "Save", exact: true }).click();
  await b.getByText("Saved locally", { exact: true }).first().waitFor();
  const afterBSave = await state();
  if (!afterBSave.some((p) => p.title === "B saved after confirmation" && p.versions.some((v) => v.content === "B NEW SAVED BODY AFTER CONFIRMATION"))) throw Error("B Save not authoritatively verified");
  await a.evaluate(() => bulkProbe.release());
  await a.waitForTimeout(400);
  report.cases.push({ name: "new-B-save-after-confirmation", dialog: raceDialog, confirmedSet, afterBSave, afterRelease: await state(), uiA: await ui(), probe: await a.evaluate(() => ({ held: bulkProbe.held, requests: bulkProbe.requests })) });
  await b.close();
  await prepare();
  await hold();
  const stageDialog = await confirm(true);
  await a.waitForFunction(() => bulkProbe.held === 1);
  await a.getByRole("button", { name: "New prompt", exact: true }).click();
  await a.getByLabel("Prompt title", { exact: true }).fill("New local draft after confirmation");
  await a.getByLabel("Prompt content", { exact: true }).fill("NEW UNSAVED LOCAL BODY");
  const newerDraft = await ui(), persistedBeforeRelease = await state();
  await a.evaluate(() => bulkProbe.release());
  await a.waitForTimeout(400);
  report.cases.push({ name: "new-local-stage-after-confirmation", dialog: stageDialog, newerDraft, persistedBeforeRelease, afterRelease: await state(), uiAfterRelease: await ui(), probe: await a.evaluate(() => ({ held: bulkProbe.held, requests: bulkProbe.requests })) });
  report.chromium = context.browser()?.version();
  await writeFile(output, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
