import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
const [extensionArg, revision, screenshotPrefix] = process.argv.slice(2);
const extension = resolve(extensionArg);
const profile = await mkdtemp(resolve(tmpdir(), "pd-deleted-controls-"));
const results = [];
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    window.deletionWrites = [];
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (message, ...args) => {
      if (["PROMPTS_SAVE", "PROMPTS_DELETE", "PROMPTS_REPLACE_ALL", "SETTINGS_SAVE"].includes(message.type)) window.deletionWrites.push(message.type);
      return original(message, ...args);
    };
  });
  await page.goto(url);
  const title = (p = page) => p.getByLabel("Prompt title", { exact: true });
  const body = (p = page) => p.getByLabel("Prompt content", { exact: true });
  const save = (p = page) => p.getByRole("button", { name: "Save", exact: true });
  const discard = () => page.getByRole("button", { name: /Discard draft and continue/i });
  const send = async (message) => {
    const response = await page.evaluate((m) => chrome.runtime.sendMessage(m), message);
    if (!response.ok) throw new Error(JSON.stringify(response));
    return response.data;
  };
  await title().waitFor();
  const seed = (await send({ type: "PROMPTS_LIST" }))[0];
  const stamp = "2026-01-01T00:00:00.000Z";
  const fixture = {
    ...seed, id: "deleted-controls", title: "Deletion controls", command: "/deleted-controls",
    aliases: [], tags: [], description: "Synthetic deletion fixture", body: "Saved {{subject}}",
    variables: { subject: { name: "subject", required: true, inputKind: "text" } },
    versions: [{ id: "v1", promptId: "deleted-controls", label: "Original", content: "Saved {{subject}}", changelog: "Fixture", createdAt: stamp, createdBy: "local user", isDefault: true }],
    defaultVersionId: "v1", usageCount: 0, useCount: 0, hostUseStats: {}, lastUsedAt: undefined,
    variants: [{ id: "brief", promptId: "deleted-controls", name: "Brief", suffix: "brief", content: "Variant", createdAt: stamp, updatedAt: stamp }]
  };
  const record = (name, passed, observed) => results.push({ name, passed: Boolean(passed), observed });
  const records = () => send({ type: "PROMPTS_LIST" });
  const readFields = async () => ({
    title: await title().inputValue(), body: await body().inputValue(),
    defaultValue: await page.getByLabel("Default value for subject", { exact: true }).inputValue(),
    variant: await page.getByLabel("Variant name", { exact: true }).inputValue(),
    note: await page.getByLabel("Changelog", { exact: true }).inputValue(),
    minor: await page.getByLabel("Minor edit without version", { exact: true }).isChecked()
  });
  const optionalFields = async () => {
    if (!await page.getByLabel("Default value for subject", { exact: true }).count()) return { title: await title().count() ? await title().inputValue() : null };
    return readFields();
  };
  async function select(p, item) {
    await p.getByRole("button", { name: `${item.title} ${item.command}`, exact: true }).click();
    await p.waitForFunction(({ t, b }) => document.querySelector('[aria-label="Prompt title"]')?.value === t && document.querySelector('[aria-label="Prompt content"]')?.value === b, { t: item.title, b: item.body });
  }
  async function prepare() {
    await send({ type: "PROMPTS_REPLACE_ALL", prompts: [fixture, seed] });
    await page.reload(); await select(page, fixture);
  }
  async function dirty() {
    await title().fill("Local deleted draft"); await body().fill("Local {{subject}}");
    await page.getByLabel("Default value for subject", { exact: true }).fill("Local default");
    await page.getByLabel("Variant name", { exact: true }).fill("Local variant");
    await page.getByLabel("Changelog", { exact: true }).fill("Local note");
    await page.getByLabel("Minor edit without version", { exact: true }).check();
  }
  async function remoteDelete() {
    const other = await context.newPage();
    await other.goto(url); await select(other, fixture);
    other.on("dialog", (dialog) => dialog.accept());
    await other.getByRole("button", { name: "Delete", exact: true }).click();
    await other.waitForTimeout(250); await other.close(); await page.waitForTimeout(500);
  }
  const dialogs = [];
  let dialogAction = "dismiss";
  page.on("dialog", async (dialog) => {
    dialogs.push({ message: dialog.message(), action: dialogAction });
    await (dialogAction === "accept" ? dialog.accept() : dialog.dismiss());
  });
  await prepare(); await dirty(); const original = await readFields(); await remoteDelete();
  let snapshot = await records(); let dialogCount = dialogs.length;
  await page.getByRole("button", { name: `${seed.title} ${seed.command}`, exact: true }).click();
  await page.waitForTimeout(100);
  record("Cancel sidebar departure preserves deleted draft", dialogs.length === dialogCount + 1 && JSON.stringify(await optionalFields()) === JSON.stringify(original) && JSON.stringify(await records()) === JSON.stringify(snapshot), { dialogs: dialogs.slice(dialogCount), fields: await optionalFields() });
  dialogCount = dialogs.length;
  await page.getByRole("button", { name: "New prompt", exact: true }).click();
  await page.waitForTimeout(150);
  record("Cancel New prompt does not create or discard", dialogs.length === dialogCount + 1 && JSON.stringify(await optionalFields()) === JSON.stringify(original) && JSON.stringify(await records()) === JSON.stringify(snapshot), { dialogs: dialogs.slice(dialogCount), fields: await optionalFields(), records: await records() });

  await prepare(); await dirty(); await remoteDelete();
  const survivor = (await records()).find((item) => item.id === seed.id);
  const peer = await context.newPage(); await peer.goto(url); await select(peer, survivor);
  await title(peer).fill("Latest survivor"); await body(peer).fill("Latest survivor body");
  await save(peer).click(); await peer.getByText("Saved locally", { exact: true }).first().waitFor(); await peer.close();
  await page.waitForTimeout(500); snapshot = await records();
  if (await discard().count()) {
    const writesBefore = await page.evaluate(() => window.deletionWrites.length);
    await discard().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    record("Keyboard discard reads latest survivor without writes", await title().inputValue() === "Latest survivor" && await body().inputValue() === "Latest survivor body" && await page.evaluate(() => window.deletionWrites.length) === writesBefore && JSON.stringify(await records()) === JSON.stringify(snapshot), { fields: { title: await title().inputValue(), body: await body().inputValue() }, before: snapshot, after: await records() });
  } else record("Keyboard discard reads latest survivor without writes", false, { missingRecoveryAction: true });

  await prepare(); await dirty(); dialogAction = "accept";
  await page.getByRole("button", { name: "Delete", exact: true }).click(); await page.waitForTimeout(500);
  record("Own confirmed Delete completes normally", !(await records()).some((item) => item.id === fixture.id) && await title().inputValue() === seed.title && !await discard().count(), { records: await records(), title: await title().inputValue() });
  dialogAction = "dismiss";

  await prepare(); await dirty(); const submitted = await readFields();
  await page.evaluate(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (message, ...args) => {
      if (message.type === "PROMPTS_SAVE") { window.releaseDeletionSave = () => original(message, ...args); return; }
      return original(message, ...args);
    };
  });
  await save().click(); await page.waitForFunction(() => typeof window.releaseDeletionSave === "function");
  await remoteDelete(); snapshot = await records(); await page.evaluate(() => window.releaseDeletionSave()); await page.waitForTimeout(500);
  record("Pending guarded Save cannot resurrect remotely deleted record", JSON.stringify(await records()) === JSON.stringify(snapshot) && JSON.stringify(await optionalFields()) === JSON.stringify(submitted) && await discard().count() === 1, { fields: await optionalFields(), before: snapshot, after: await records(), text: await page.locator("body").innerText() });

  await prepare(); await dirty(); await remoteDelete(); snapshot = await records();
  if (await discard().count()) {
    await page.evaluate(() => {
      const original = chrome.runtime.sendMessage.bind(chrome.runtime);
      let held = false;
      chrome.runtime.sendMessage = (message, ...args) => {
        if (message.type === "PROMPTS_LIST" && !held) { held = true; window.releaseDiscardRead = () => original(message, ...args); return; }
        return original(message, ...args);
      };
    });
    const writesBefore = await page.evaluate(() => window.deletionWrites.length);
    await discard().click(); await page.waitForFunction(() => typeof window.releaseDiscardRead === "function");
    const editable = await title().isEditable();
    if (editable) await title().fill("Late input during discard");
    await page.evaluate(() => window.releaseDiscardRead()); await page.waitForTimeout(500);
    const safeOutcome = editable
      ? await title().inputValue() === "Late input during discard" && await discard().count() === 1
      : await title().inputValue() === seed.title && await discard().count() === 0;
    record("Pending discard does not silently lose later input", safeOutcome && JSON.stringify(await records()) === JSON.stringify(snapshot) && await page.evaluate(() => window.deletionWrites.length) === writesBefore, { editableDuringRead: editable, title: await title().inputValue(), before: snapshot, after: await records() });
  } else record("Pending discard does not silently lose later input", false, { missingRecoveryAction: true });

  for (const width of [1280, 640, 375]) {
    await page.setViewportSize({ width, height: 720 }); await prepare(); await dirty();
    const field = page.getByLabel("Changelog", { exact: true }); await field.focus();
    await remoteDelete();
    if (!await discard().count()) { record(`Recovery geometry ${width}`, false, { missingRecoveryAction: true }); continue; }
    const alert = page.getByRole("alert").filter({ hasText: /deleted|removed/i }).first();
    const box = await alert.boundingBox(), actionBox = await discard().boundingBox(), fieldBox = await field.boundingBox();
    const focus = await field.evaluate((element) => document.activeElement === element);
    if (screenshotPrefix) await page.screenshot({ path: `${screenshotPrefix}-${width}.png` });
    record(`Recovery geometry ${width}`, box && actionBox && fieldBox && box.y >= 0 && box.y + box.height <= 720 && actionBox.x >= 0 && actionBox.x + actionBox.width <= width && fieldBox.y >= box.y + box.height && fieldBox.y + fieldBox.height <= 720 && focus && JSON.stringify(await readFields()) === JSON.stringify(original), { box, actionBox, fieldBox, focus, fields: await readFields() });
  }
  console.log(JSON.stringify({ kind: "synthetic actual deleted-draft candidate controls", revision, extension, passed: results.filter((result) => result.passed).length, total: results.length, results }, null, 2));
} finally {
  await context?.close(); await rm(profile, { recursive: true, force: true });
}
