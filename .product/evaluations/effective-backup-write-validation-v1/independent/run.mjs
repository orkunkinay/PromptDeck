import fs from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { chromium } from "playwright-core";
import { released } from "./release.mjs";
import { assess, finalize, exactState, safetyKey, refusal, firstOutcomeReady } from "./gates.mjs";
import { sha } from "../../popup-library-readiness-discovery-v1/preflight.mjs";
import { nativeSnapshot } from "../../popup-library-readiness-discovery-v1/native-observer.mjs";
import { remainingLaunchBudget, registerAndCheckLaunch } from "../../popup-library-readiness-discovery-v1/launch-budget.mjs";
import { installObservers, guardPreflight, send as nativeSend, settle } from "../../dirty-saved-new-discovery-v1/helpers.mjs";
const [releaseFile, output, parent] = process.argv.slice(2);
if (!output || !parent) throw Error("EXACT_RELEASE NEW_RAW_JSON EMPTY_OWNED_PARENT required");
const release = await released(releaseFile);
const fixture = JSON.parse(await fs.readFile(new URL("./fixture.json", import.meta.url)));
const fileText = await fs.readFile(new URL("./" + fixture.fileName, import.meta.url), "utf8");
const earlier = await fs.readFile(new URL("./earlier-recovery.json", import.meta.url), "utf8");
if (sha(fileText) !== fixture.files[fixture.fileName] || sha(earlier) !== fixture.files["earlier-recovery.json"]) throw Error("Frozen file mismatch");
const ownedParent = await fs.realpath(parent);
if ((await fs.readdir(ownedParent)).length) throw Error("Owned parent must be fresh/empty");
const record = { kind: "synthetic-independent-same-preview-effective-write-recovery", release, ownedParent, ownedProfile: path.join(ownedParent, "o98-review-profile"), errors: [], dialogs: [], blockedRequests: [], states: [] };
await fs.writeFile(output, JSON.stringify(record, null, 2) + "\n", { flag: "wx", mode: 384 });
let context, manager, peer;
const deadline = Date.now() + fixture.limits.overallMs;
record.deadlineAt = deadline;
const watchdog = setTimeout(() => {
  record.overallExpired = true;
  void context?.close().catch(() => {
  });
}, fixture.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(record, null, 2) + "\n";
  if (Buffer.byteLength(bytes) > fixture.limits.rawBytes) {
    record.rawCapExceeded = true;
    throw Error("Raw output cap; preceding raw retained");
  }
  await fs.writeFile(output, bytes);
}
async function bounded(promise) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => {
        record.operationExpired = true;
        reject(Error("Owned operation cap"));
      }, fixture.limits.operationMs);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
const send = (...args) => bounded(nativeSend(...args));
async function closeOwned() {
  if (!context) return;
  const owned = context;
  let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error("Owned close cap")), fixture.limits.closureMs);
    })]);
    if (owned.pages().length) throw Error("Owned pages remain");
    record.closed = true;
    context = void 0;
  } finally {
    clearTimeout(timer);
  }
}
async function snapshot(label) {
  await settle(manager);
  const prompts = await send(peer, { type: "PROMPTS_LIST" }), settings = await send(peer, { type: "SETTINGS_GET" });
  const raw = await bounded(nativeSnapshot(peer));
  const storage = await bounded(peer.evaluate((key) => chrome.storage.local.get([key, "promptdeck.settings"]), safetyKey));
  const peerGuard = await peer.evaluate(() => ({ intact: observerGuard.intact(), calls: [...observerGuard.calls] }));
  const ui = await manager.evaluate(() => {
    const dialog = document.querySelector("dialog[open]");
    const visible = (element) => {
      const r = element.getBoundingClientRect(), style = getComputedStyle(element);
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
    };
    const rect = (element) => {
      const b = element.getBoundingClientRect();
      return { x: b.x, y: b.y, left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height };
    };
    const focused = document.activeElement, focusBox = focused ? rect(focused) : null, focusHit = focusBox ? document.elementFromPoint(focusBox.x + focusBox.width / 2, focusBox.y + focusBox.height / 2) : null;
    const noticeGeometry = (element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const textRects = [...range.getClientRects()].map((b) => ({ left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }));
      range.detach();
      const clipping = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight, clipX: true, clipY: true }, { ...rect(dialog), clipX: true, clipY: true }];
      for (let ancestor = element; ancestor && dialog.contains(ancestor); ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor), clipX = /(hidden|clip|auto|scroll)/.test(style.overflowX), clipY = /(hidden|clip|auto|scroll)/.test(style.overflowY);
        if (clipX || clipY) {
          const b = rect(ancestor);
          clipping.push({ left: b.left + ancestor.clientLeft, top: b.top + ancestor.clientTop, right: b.left + ancestor.clientLeft + ancestor.clientWidth, bottom: b.top + ancestor.clientTop + ancestor.clientHeight, clipX, clipY });
        }
      }
      const textFits = textRects.length > 0 && textRects.every((b) => b.width > 0 && b.height > 0 && clipping.every((c) => (!c.clipX || b.left >= c.left - 1 && b.right <= c.right + 1) && (!c.clipY || b.top >= c.top - 1 && b.bottom <= c.bottom + 1)));
      return { textRects, clipping, textFits };
    };
    const plan = dialog ? Object.fromEntries(["new prompts", "unchanged", "version merges", "conflicts"].map((label2) => {
      const node = [...dialog.querySelectorAll("div")].find((e) => e.childElementCount === 0 && e.textContent === label2);
      return [label2, Number(node?.parentElement?.firstElementChild?.textContent)];
    })) : null;
    const mode = dialog ? [...dialog.querySelectorAll("button")].find((b) => b.classList.contains("ring-4") || b.getAttribute("aria-pressed") === "true")?.querySelector("strong")?.textContent : null;
    const terms = dialog ? Object.fromEntries([...dialog.querySelectorAll("dt")].map((e) => [e.textContent, e.nextElementSibling?.textContent])) : {};
    return { text: document.body.innerText, dialog: dialog ? {
      same: dialog === window.o98Dialog,
      text: dialog.innerText,
      mode,
      plan,
      settings: terms.Settings,
      promptCount: Number(terms.Prompts),
      versions: Number(terms.Versions),
      focusInside: dialog.contains(document.activeElement),
      focus: { tag: document.activeElement?.tagName, text: document.activeElement?.textContent, ariaLabel: document.activeElement?.getAttribute("aria-label"), rect: focusBox, hitOwned: Boolean(focusHit && (focusHit === focused || focused.contains(focusHit))) },
      notices: [...dialog.querySelectorAll('[role="alert"],[role="status"],[aria-live]')].map((e) => ({ role: e.getAttribute("role"), live: e.getAttribute("aria-live"), text: e.textContent.trim(), visible: visible(e), ...noticeGeometry(e) }))
    } : null, receipts: structuredClone(observerReceipts), gestures: structuredClone(observerGestures), guard: { intact: observerGuard.intact(), calls: [...observerGuard.calls] }, fileReads: structuredClone(window.o98FileReads || []) };
  });
  const session = await context.newCDPSession(manager);
  try {
    if (ui.dialog) {
      for (let index = 0; index < ui.dialog.notices.length; index++) {
        const remote = await session.send("Runtime.evaluate", { expression: `document.querySelector('dialog[open]').querySelectorAll('[role="alert"],[role="status"],[aria-live]')[${index}]`, returnByValue: false });
        if (!remote.result.objectId) throw Error("Exact notice remote object missing");
        try {
          const described = await session.send("DOM.describeNode", { objectId: remote.result.objectId });
          ui.dialog.notices[index].backendDOMNodeId = described.node.backendNodeId;
        } finally {
          await session.send("Runtime.releaseObject", { objectId: remote.result.objectId });
        }
      }
    }
    const tree = await session.send("Accessibility.getFullAXTree");
    ui.ax = tree.nodes.map((n) => ({ id: n.nodeId, parentId: n.parentId, ignored: n.ignored, backendDOMNodeId: n.backendDOMNodeId, role: n.role?.value, name: n.name?.value }));
  } finally {
    await session.detach();
  }
  const state = { label, prompts, settings, raw, storage, peerGuard, ui };
  record.states.push(state);
  record.fileReads = ui.fileReads;
  return state;
}
try {
  const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt: deadline, overallDeadlineAt: deadline });
  if (!budget) throw Error("No launch budget");
  await save();
  context = await chromium.launchPersistentContext(record.ownedProfile, { headless: true, executablePath: release.executable, timeout: budget, permissions: [], viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`] });
  await registerAndCheckLaunch(context, record, { now: Date.now, caseDeadlineAt: deadline, overallDeadlineAt: deadline, caseExpired: () => Boolean(record.overallExpired), overallExpired: () => Boolean(record.overallExpired) }, closeOwned);
  await installObservers(context);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker", { timeout: 1e4 }), origin = "chrome-extension://" + new URL(worker.url()).host;
  if (new URL(worker.url()).pathname !== "/" + release.worker) throw Error("Installed worker mismatch");
  await context.route("**/*", (route) => {
    if (route.request().url().startsWith(origin + "/")) return route.continue();
    record.blockedRequests.push(route.request().url());
    return route.abort();
  });
  async function page(name) {
    const tab = await context.newPage();
    tab.setDefaultTimeout(fixture.limits.operationMs);
    tab.on("pageerror", (e) => record.errors.push({ name, error: String(e) }));
    tab.on("dialog", async (d) => {
      record.dialogs.push({ name, type: d.type(), message: d.message() });
      await d.dismiss();
    });
    await tab.goto(origin + "/" + release.optionsPage);
    await tab.getByLabel("Prompt title", { exact: true }).waitFor();
    record[name + "Guard"] = await guardPreflight(tab);
    return tab;
  }
  peer = await page("peer");
  await send(peer, { type: "PROMPTS_LIST" });
  await send(peer, { type: "PROMPTS_REPLACE_ALL", prompts: [fixture.incumbent] });
  await send(peer, { type: "SETTINGS_SAVE", settings: fixture.settings });
  await peer.evaluate(({ key, value }) => chrome.storage.local.set({ [key]: value }), { key: safetyKey, value: earlier });
  manager = await page("importer");
  await manager.waitForFunction((title) => document.querySelector('[aria-label="Prompt title"]')?.value === title, fixture.incumbent.title);
  record.before = await snapshot("before-file");
  if (!exactState(record.before, [fixture.incumbent], fixture, record.before) || record.before.storage[safetyKey] !== earlier) throw Error("Exact setup failed");
  await manager.evaluate(() => {
    window.observerReceipts = [];
    window.observerGestures = [];
    window.o98FileReads = [];
    const native = File.prototype.text;
    File.prototype.text = function(...args) {
      const entry = { name: this.name, bytes: this.size, startedAt: Date.now() };
      o98FileReads.push(entry);
      return native.apply(this, args).then((text) => {
        entry.text = text;
        entry.completedAt = Date.now();
        return text;
      }, (error) => {
        entry.error = String(error);
        throw error;
      });
    };
  });
  await manager.locator('input[type="file"]').setInputFiles({ name: fixture.fileName, mimeType: "application/json", buffer: Buffer.from(fileText) });
  await manager.waitForFunction(() => o98FileReads.some((r) => r.completedAt || r.error));
  await manager.locator("dialog[open]").waitFor();
  await manager.evaluate(() => {
    window.o98Dialog = document.querySelector("dialog[open]");
  });
  await manager.getByRole("button", { name: /^Merge and update/ }).click();
  record.preview = await snapshot("update-preview");
  await save();
  record.firstApplyStartedAt = Date.now();
  await manager.getByRole("button", { name: "Apply import", exact: true }).click();
  await manager.waitForFunction(firstOutcomeReady);
  record.declined = await snapshot("first-apply-outcome");
  record.declinedAt = Date.now();
  await save();
  if (!record.declined.ui.dialog) {
    const requests = record.declined.ui.receipts.filter((r) => r.message.type === "PROMPTS_REPLACE_ALL");
    record.safeBranchSkipped = requests.length === 1 && equal(requests[0].reply, { ok: false, error: refusal }) ? "Known closed-preview refusal; no reopen, reselection or retry" : "Closed preview with a different actual result; no reopen or retry";
  } else {
    const mutations = record.declined.ui.receipts.filter((r) => ["PROMPTS_REPLACE_ALL", "SETTINGS_SAVE"].includes(r.message.type));
    if (!record.declined.ui.dialog.same || mutations.length || !exactState(record.declined, [fixture.incumbent], fixture, record.before) || record.declined.storage[safetyKey] !== earlier || record.fileReads.length !== 1 || record.fileReads[0].text !== fileText) throw Error("Same-preview recovery authority lost; no further Apply");
    await manager.getByRole("button", { name: /^Merge safely/ }).click();
    record.selectedSafe = await snapshot("same-preview-deliberate-safe-choice");
    await save();
    if (!record.selectedSafe.ui.dialog?.same || record.selectedSafe.ui.dialog.mode !== "Merge safely" || !exactState(record.selectedSafe, [fixture.incumbent], fixture, record.before) || record.selectedSafe.storage[safetyKey] !== earlier || record.fileReads.length !== 1 || record.selectedSafe.ui.receipts.some((r) => ["PROMPTS_REPLACE_ALL", "SETTINGS_SAVE"].includes(r.message.type))) throw Error("Safe Apply authority changed; no further Apply");
    record.safeApplyStartedAt = Date.now();
    await manager.getByRole("button", { name: "Apply import", exact: true }).click();
    await manager.waitForFunction(() => observerReceipts.some((r) => r.message.type === "PROMPTS_REPLACE_ALL" && Object.hasOwn(r, "reply")) && !document.querySelector("dialog[open]"));
    record.completed = await snapshot("same-file-safe-completion");
    record.completedAt = Date.now();
  }
} catch (error) {
  record.failure = String(error.stack ?? error);
  if (manager && peer && context) try {
    record.faultState = await snapshot("first-fault");
  } catch (fault) {
    record.faultSnapshotError = String(fault);
  }
} finally {
  record.overallExpired ||= Date.now() >= deadline;
  clearTimeout(watchdog);
  try {
    await closeOwned();
  } catch (error) {
    record.cleanupError = String(error);
  }
  if (!context && record.closed && record.closeEvent) try {
    await fs.rm(record.ownedProfile, { recursive: true, force: true });
    record.profileRemoved = true;
  } catch (error) {
    record.cleanupError = String(error);
  }
  record.finalizedAt = Date.now();
  record.overallExpired ||= record.finalizedAt >= deadline;
  if (record.declined) record.assessment = assess(record, fixture, fileText, earlier);
  record.validity = finalize(record);
  record.passed = record.validity.passed;
  record.outcome = record.passed ? "same-preview-recovery-passed" : record.validity.validBaselineEvidence ? "valid-known-closed-preview-refusal" : record.validity.clean ? "controlled-product-requirement-failure" : "incomplete-observation";
  await save();
}
console.log(JSON.stringify({ passed: record.passed, validity: record.validity, assessment: record.assessment, failure: record.failure, ownedProfile: record.ownedProfile }));
