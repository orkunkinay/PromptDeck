import fs from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { chromium } from "playwright-core";
import { released } from "./preflight.mjs";
import { assess, finalize, safetyKey, sameStore, emptyTerminalEvidence } from "./gates.mjs";
import { sha } from "../popup-library-readiness-discovery-v1/preflight.mjs";
import { nativeSnapshot } from "../popup-library-readiness-discovery-v1/native-observer.mjs";
import { remainingLaunchBudget, registerAndCheckLaunch } from "../popup-library-readiness-discovery-v1/launch-budget.mjs";
import { installObservers, guardPreflight, send as nativeSend, settle } from "../dirty-saved-new-discovery-v1/helpers.mjs";
const [releaseFile, output, parent] = process.argv.slice(2);
if (!output ||
   !parent) throw Error("EXACT_RELEASE NEW_RAW_JSON EMPTY_OWNED_PARENT required");
const protocol = JSON.parse(await fs.readFile(new URL("./protocol.json", import.meta.url)));
const release = await released(releaseFile, protocol);
const ownedParent = await fs.realpath(parent);
if ((await fs.readdir(ownedParent)).length) throw Error("Owned parent must be fresh/empty");
const record = {
  kind: protocol.kind,
  release,
  ownedProfile: path.join(ownedParent, "o105-own-backup-profile"),
  states: [],
  exports: {},
  choices: [],
  cancellations: [],
  fileReads: [],
  settingsWrites: [],
  deletionDialogs: [],
  unexpectedDialogs: [],
  errors: [],
  blockedRequests: []
};
const reserved = await fs.open(output, "wx", 384);
await reserved.close();
let context, manager, peer, phase = "setup";
const dialogWork = [];
const deadline = Date.now() + protocol.limits.overallMs;
record.deadlineAt = deadline;
const watchdog = setTimeout(() => {
  record.expired = true;
  void context?.close().catch(() => {
  });
}, protocol.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(record, null, 2) + "\n";
  if (Buffer.byteLength(bytes) > protocol.limits.rawBytes) {
    record.rawCapExceeded = true;
    throw Error("Raw cap; preceding checkpoint preserved");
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
      }, protocol.limits.operationMs);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
const send = (...args) => bounded(nativeSend(...args));
function healthy() {
  if (record.unexpectedDialogs.length) throw Error("Unexpected dialog retained; no subsequent action");
}
async function closeOwned() {
  if (!context) return;
  const owned = context;
  let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error("Owned close cap")), protocol.limits.closureMs);
    })]);
    if (owned.pages().length) throw Error("Owned pages remain");
    record.closed = true;
    context = void 0;
  } finally {
    clearTimeout(timer);
  }
}
async function utilities() {
  await manager.getByRole("button", { name: "Export backup", exact: true }).waitFor();
  await manager.getByRole("button", { name: "Import backup", exact: true }).waitFor();
}
async function mainIdentity() {
  return manager.evaluate(() => ({ documentId: window.o105DocumentId, url: location.href }));
}

async function clearReceipts() {
  await manager.evaluate(() => {
    window.observerReceipts = [];
    window.observerGestures = [];
  });
}
async function snapshot(label) {
  healthy();
  await settle(manager);
  const prompts = await send(peer, { type: "PROMPTS_LIST" }), settings = await send(peer, { type: "SETTINGS_GET" }), raw = await bounded(nativeSnapshot(peer));
  const storage = await peer.evaluate(() => chrome.storage.local.get(null));
  const peerGuard = await peer.evaluate(() => ({ intact: observerGuard.intact(), calls: [...observerGuard.calls] }));
  const ui = await manager.evaluate((copy) => {
    const dialog = document.querySelector("dialog[open]");
    const fileHeading = dialog ? [...dialog.querySelectorAll("h2")].find((e) => e.textContent.trim() === "Backup file") : null;
    const terms = dialog ? Object.fromEntries([...dialog.querySelectorAll("dt")].map((e) => [e.textContent, e.nextElementSibling?.textContent])) : {};
    const clicks = (text) => observerGestures.filter((e) => e.type === "click" &&
       e.trusted &&
       e.label.trim() === text).length;
    const clippedText = (element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const textRects = [...range.getClientRects()].filter((r) => r.width > 0 &&
         r.height > 0).map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }));
      range.detach();
      const clipping = [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight, clipX: true, clipY: true }];
      for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor), clipX = /(auto|scroll|hidden|clip)/.test(style.overflowX), clipY = /(auto|scroll|hidden|clip)/.test(style.overflowY);
        if (clipX ||
           clipY) {
          const b = ancestor.getBoundingClientRect();
          clipping.push({
            tag: ancestor.tagName,
            classes: ancestor.className,
            left: b.left + ancestor.clientLeft,
            top: b.top + ancestor.clientTop,
            right: b.left + ancestor.clientLeft + ancestor.clientWidth,
            bottom: b.top + ancestor.clientTop + ancestor.clientHeight,
            clipX,
            clipY
          });
        }
      }
      const textFits = textRects.length > 0 &&
         textRects.every((r) => clipping.every((c) => (!c.clipX ||
         r.left >= c.left - 1 &&
         r.right <= c.right + 1) &&
         (!c.clipY ||
         r.top >= c.top - 1 &&
         r.bottom <= c.bottom + 1)));
      return { textRects, clipping, textFits };
    };
    const matches = [...document.querySelectorAll("p")].filter((e) => e.textContent.trim() === copy).map((e) => {
      const b = e.getBoundingClientRect(), style = getComputedStyle(e), geometry = clippedText(e);
      return {
        text: e.textContent.trim(),
        tag: e.tagName,
        role: e.getAttribute("role"),
        live: e.getAttribute("aria-live"),
        rect: {
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          top: b.top,
          bottom: b.bottom,
          left: b.left,
          right: b.right
        },
        visible: b.width > 0 &&
         b.height > 0 &&
         b.top >= 0 &&
         b.bottom <= innerHeight &&
         b.left >= 0 &&
         b.right <= innerWidth &&
         style.visibility !== "hidden" &&
         style.display !== "none" &&
         geometry.textFits,
        ...geometry,
        parentText: e.parentElement?.innerText
      };
    });
    return {
      text: document.body.innerText,
      documentId: window.o105DocumentId,
      url: location.href,
      dialog: dialog ? {
        text: dialog.innerText,
        filename: fileHeading?.nextElementSibling?.textContent ||
       "",
        prompts: Number(terms.Prompts),
        settings: terms.Settings,
        cancelMatches: [...dialog.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Cancel").length,
        trustedImportClicks: clicks("Import backup")
      } : null,
      emptyMatches: matches,
      cancelClicks: clicks("Cancel"),
      deleteClicks: clicks("Delete all library prompts"),
      applyClicks: clicks("Apply import"),
      receipts: structuredClone(observerReceipts),
      guard: { intact: observerGuard.intact(), calls: [...observerGuard.calls] }
    };
  }, protocol.emptyCopy);
  const session = await context.newCDPSession(manager);
  try {
    const tree = await session.send("Accessibility.getFullAXTree");
    ui.ax = tree.nodes.filter((n) => !n.ignored).map((n) => ({ role: n.role?.value, name: n.name?.value }));
  } finally {
    await session.detach();
  }
  const state = { label, prompts, settings, raw, storage, peerGuard, ui };
  record.states.push(state);
  return state;
}
async function configure(trigger) {
  const start = await manager.evaluate(() => observerReceipts.length);
  await manager.getByLabel("PromptDeck trigger", { exact: true }).fill(trigger);
  await manager.waitForFunction(({ start: start2, trigger: trigger2 }) => observerReceipts.slice(start2).some((r) => r.message.type === "SETTINGS_SAVE" &&
     r.reply?.ok === true &&
     r.reply.data.trigger === trigger2), { start, trigger });
  const writes = await manager.evaluate((start2) => observerReceipts.slice(start2).filter((r) => r.message.type === "SETTINGS_SAVE"), start);
  if (writes.length !== 1 ||
     !equal(writes[0].message.settings, writes[0].reply.data)) throw Error("Exact single settings save not acknowledged");
  record.settingsWrites.push(writes[0]);
}
async function exportOwn(name) {
  const startedAt = Date.now(), pending = manager.waitForEvent("download", { timeout: protocol.limits.operationMs });
  await manager.getByRole("button", { name: "Export backup", exact: true }).click();
  const download = await pending;
  const filename = download.suggestedFilename();
  if (path.basename(filename) !== filename) throw Error("Unexpected download filename");
  const directory = path.join(path.dirname(output), "downloads", name);
  await fs.mkdir(directory, { recursive: true, mode: 448 });
  const target = path.join(directory, filename);
  const handle = await fs.open(target, "wx", 384);
  await handle.close();
  await download.saveAs(target);
  const bytes = await fs.readFile(target);
  await fs.chmod(target, 256);
  const mode = (await fs.stat(target)).mode & 511;
  const file = {
    path: target,
    filename,
    bytes: bytes.length,
    sha256: sha(bytes),
    text: bytes.toString("utf8"),
    backup: JSON.parse(bytes),
    startedAt,
    completedAt: Date.now(),
    downloadUrl: download.url(),
    mode
  };
  record.exports[name] = file;
  await save();
  return file;
}
async function chooseOwn(file) {
  const actual = await fs.readFile(file.path);
  if (sha(actual) !== file.sha256 ||
     actual.toString("utf8") !== file.text ||
     ((await fs.stat(file.path)).mode & 511) !== 256) throw Error("Captured immutable export changed");
  const mainBefore = await mainIdentity();
  const start = await manager.evaluate(() => o105FileReads.length), pending = manager.waitForEvent("filechooser", { timeout: protocol.limits.operationMs });
  await manager.getByRole("button", { name: "Import backup", exact: true }).click();
  const chooser = await pending;
  const mainAfterChooser = await mainIdentity();
  const element = chooser.element();
  const input = await element.evaluate((el) => ({
    tag: el.tagName,
    type: el.type,
    accept: el.accept,
    multiple: el.multiple,
    connected: el.isConnected,
    sameInput: el === document.querySelector('input[type="file"]'),
    ownerDocumentMatches: el.ownerDocument === document,
    documentId: window.o105DocumentId,
    ownerUrl: el.ownerDocument.URL
  }));
  input.ownerFrameIsMain = await element.ownerFrame() === manager.mainFrame();
  const choice = {
    input,
    mainBefore,
    mainAfterChooser,
    path: file.path,
    filename: file.filename,
    sha256: sha(actual),
    chooserType: "filechooser",
    multiple: chooser.isMultiple(),
    documentId: mainAfterChooser.documentId
  };
  record.choices.push(choice);
  if (!equal(mainBefore, mainAfterChooser) || mainBefore.url !== record.managerUrl ||
      typeof mainBefore.documentId !== "string" || !mainBefore.documentId ||
      input.ownerUrl !== record.managerUrl || !input.ownerFrameIsMain || !input.ownerDocumentMatches || !input.sameInput || !input.connected) {
    throw Error("Exact chooser owner or main document changed before file selection");
  }
  await chooser.setFiles(file.path);
  await manager.waitForFunction((start2) => o105FileReads.length > start2 &&
     o105FileReads.at(-1).completedAt, start);
  await settle(manager);
  choice.mainAfterRead = await mainIdentity();
  if (!equal(choice.mainAfterRead, mainBefore)) throw Error("Main document changed during own-file read");
  record.fileReads.push(...await manager.evaluate((start2) => structuredClone(o105FileReads.slice(start2)), start));
  healthy();
}
async function cancelPreview(name) {
  const buttons = manager.locator("dialog[open]").getByRole("button", { name: "Cancel", exact: true });
  const count = await buttons.count();
  if (count !== 2) throw Error("Expected exact header/footer Cancel pair");
  record.cancellations.push({ phase: name, matchCount: count, selectedIndex: 0 });
  await buttons.first().click();
  await manager.locator("dialog[open]").waitFor({ state: "detached" });
}
async function optionalEmptyScreenshot() {
  const target = path.join(path.dirname(output), "empty-selection.png"), sidecar = path.join(path.dirname(output), "empty-selection-artifact.json");
  let artifact = { phase: "empty-selection-before-scroll-or-Cancel", optional: true };
  try {
    const reservation = await fs.open(target, "wx", 384);
    await reservation.close();
    await manager.screenshot({ path: target, timeout: protocol.limits.operationMs });
    const bytes = await fs.readFile(target);
    artifact = {
      ...artifact,
      file: "empty-selection.png",
      bytes: bytes.length,
      sha256: sha(bytes),
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20)
    };
  } catch (error) {
    artifact.error = String(error);
  }
  await fs.writeFile(sidecar, JSON.stringify(artifact, null, 2) + "\n", { flag: "wx", mode: 384 }).catch((error) => console.error(JSON.stringify({ optionalArtifactError: String(error), file: sidecar })));
}
try {
  await save();
  const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt: deadline, overallDeadlineAt: deadline });
  if (budget <= 0) throw Error("No remaining launch budget");
  context = await chromium.launchPersistentContext(record.ownedProfile, {
    headless: true,
    executablePath: release.executable,
    timeout: budget,
    permissions: [],
    acceptDownloads: true,
    viewport: protocol.viewport,
    args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`]
  });
  await registerAndCheckLaunch(context, record, {
    now: Date.now,
    caseDeadlineAt: deadline,
    overallDeadlineAt: deadline,
    caseExpired: () => Boolean(record.expired),
    overallExpired: () => Boolean(record.expired)
  }, closeOwned);
  await installObservers(context);
  await context.addInitScript(() => {
    window.o105DocumentId = crypto.randomUUID();
    window.o105FileReads = [];
    const native = File.prototype.text;
    File.prototype.text = function(...args) {
      const r = { name: this.name, bytes: this.size, startedAt: Date.now() };
      o105FileReads.push(r);
      return native.apply(this, args).then((text) => {
        r.text = text;
        r.completedAt = Date.now();
        return text;
      }, (error) => {
        r.error = String(error);
        throw error;
      });
    };
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker", { timeout: 1e4 }), origin = "chrome-extension://" + new URL(worker.url()).host;
  record.managerUrl = origin + "/" + release.optionsPage;
  await context.route("**/*", (route) => {
    if (route.request().url().startsWith(origin + "/")) return route.continue();
    record.blockedRequests.push(route.request().url());
    return route.abort();
  });
  async function page(name) {
    const tab = await context.newPage();
    tab.setDefaultTimeout(protocol.limits.operationMs);
    tab.on("pageerror", (e) => record.errors.push({ name, error: String(e) }));
    tab.on("dialog", (dialog) => {
      const work = (async () => {
        const entry = { name, phase, type: dialog.type(), message: dialog.message(), handled: false };
        if (name === "manager" &&
           phase === "delete-library" &&
           entry.type === "confirm" &&
           entry.message === protocol.deleteQuestion &&
           record.deletionDialogs.length === 0) {
          record.deletionDialogs.push(entry);
          await dialog.accept();
          entry.handled = true;
        } else {
          record.unexpectedDialogs.push(entry);
          await dialog.dismiss();
          entry.handled = true;
        }
      })();
      dialogWork.push(work);
    });
    await tab.goto(origin + "/" + release.optionsPage);
    await tab.getByLabel("Prompt title", { exact: true }).waitFor();
    record[name + "Guard"] = await guardPreflight(tab);
    return tab;
  }
  manager = await page("manager");
  peer = await page("peer");
  await utilities();
  await configure(protocol.exportedTrigger);
  const configured = await snapshot("configured");
  if (!configured.prompts.length) throw Error("Natural populated library control missing");
  await clearReceipts();
  const populated = await exportOwn("populated");
  await chooseOwn(populated);
  await manager.locator("dialog[open]").waitFor();
  const preview = await snapshot("populatedPreview");
  if (preview.ui.dialog.prompts !== configured.prompts.length ||
     preview.ui.dialog.settings !== "Included") throw Error("Own populated export failed positive preview");
  await cancelPreview("populated");
  const cancelled = await snapshot("populatedCancelled");
  if (!sameStore(configured, cancelled)) throw Error("Positive Cancel changed saved state");
  await save();
  await clearReceipts();
  phase = "delete-library";
  await manager.getByRole("button", { name: protocol.deleteButton, exact: true }).click();
  await bounded(Promise.all(dialogWork));
  healthy();
  await manager.waitForFunction(() => observerReceipts.some((r) => r.message.type === "PROMPTS_REPLACE_ALL" &&
     r.reply?.ok === true));
  phase = "observe";
  const deleted = await snapshot("deleted");
  record.deleteWrites = deleted.ui.receipts.filter((r) => ["PROMPTS_REPLACE_ALL", "SETTINGS_SAVE", "PROMPTS_SAVE", "PROMPTS_DELETE", "PROMPTS_DUPLICATE", "PROMPTS_RECORD_USAGE"].includes(r.message.type));
  if (deleted.prompts.length) throw Error("Natural deletion did not empty saved library");
  await save();
  const oldDocument = deleted.ui.documentId;
  await manager.reload();
  await utilities();
  await guardPreflight(manager);
  await manager.getByLabel("PromptDeck trigger", { exact: true }).waitFor();
  await manager.waitForFunction((trigger) => observerReceipts.some((r) => r.message.type === "PROMPTS_LIST" &&
     r.reply?.ok &&
     Array.isArray(r.reply.data) &&
     r.reply.data.length === 0) &&
     document.querySelector('[aria-label="PromptDeck trigger"]')?.value === trigger, protocol.exportedTrigger);
  const emptyReloaded = await snapshot("emptyReloaded");
  record.emptyDocumentChanged = emptyReloaded.ui.documentId !== oldDocument;
  if (emptyReloaded.prompts.length) throw Error("Empty library reseeded on reload");
  await exportOwn("empty");
  await configure(protocol.currentTrigger);
  const current = await snapshot("currentConfigured");
  await clearReceipts();
  await chooseOwn(record.exports.empty);
  try {
    const terminal = await manager.waitForFunction(emptyTerminalEvidence, { filename: record.exports.empty.filename, copy: protocol.emptyCopy }, { timeout: protocol.limits.operationMs });
    record.emptyTerminal = await terminal.jsonValue();
    await terminal.dispose();
  } catch (error) {
    record.emptyTerminalPartial = await snapshot("emptyTerminalPartial");
    throw Error("No completed empty-file terminal evidence: " + String(error));
  }
  const empty = await snapshot("emptyOutcome");
  await optionalEmptyScreenshot();
  if (empty.ui.dialog) {
    await cancelPreview("empty");
    await snapshot("emptyCancelled");
  }
  await save();
} catch (error) {
  record.failure = String(error.stack ?? error);
  if (context &&
     manager &&
     peer) try {
    await snapshot("firstFault");
  } catch (fault) {
    record.faultSnapshotError = String(fault);
  }
} finally {
  record.expired ||= Date.now() >= deadline;
  clearTimeout(watchdog);
  try {
    await bounded(Promise.all(dialogWork));
    await closeOwned();
  } catch (error) {
    record.cleanupError = String(error);
  }
  if (!context &&
     record.closed &&
     record.closeEvent) try {
    await fs.rm(record.ownedProfile, { recursive: true, force: true });
    record.profileRemoved = true;
  } catch (error) {
    record.cleanupError = String(error);
  }
  record.finalizedAt = Date.now();
  record.expired ||= record.finalizedAt >= deadline;
  if (record.states.some((s) => s.label === "emptyOutcome")) record.assessment = assess(record, protocol);
  record.validity = finalize(record);
  record.outcome = record.validity.validObservation ? record.assessment.classification : "incomplete-observation";
  await save();
}
console.log(JSON.stringify({
  outcome: record.outcome,
  validity: record.validity,
  assessment: record.assessment,
  failure: record.failure,
  ownedProfile: record.ownedProfile
}));
