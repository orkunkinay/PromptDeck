import fs from "node:fs/promises";
import {installLostAckObserver} from "./loss-observer.mjs";
import path from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { chromium } from "playwright-core";
import { released } from "./preflight.mjs";
import { assess, finalize, safetyKey } from "./gates.mjs";
import { sha } from "../../popup-library-readiness-discovery-v1/preflight.mjs";
import { nativeSnapshot } from "../../popup-library-readiness-discovery-v1/native-observer.mjs";
import { remainingLaunchBudget, registerAndCheckLaunch } from "../../popup-library-readiness-discovery-v1/launch-budget.mjs";
import { installObservers, guardPreflight, send as nativeSend, settle } from "../../dirty-saved-new-discovery-v1/helpers.mjs";
const [releaseFile, output, parent] = process.argv.slice(2);
if (!output ||
   !parent) throw Error("EXACT_RELEASE NEW_RAW_JSON EMPTY_OWNED_PARENT required");
const protocol = JSON.parse(await fs.readFile(new URL("./protocol.json", import.meta.url)));
const release = await released(releaseFile, protocol);
const fixtureText = await fs.readFile(new URL("../" + protocol.fixture, import.meta.url), "utf8");
const earlier = await fs.readFile(new URL("../" + protocol.recovery, import.meta.url), "utf8");
if (sha(fixtureText) !== protocol.fixtureSha256 ||
   Buffer.byteLength(fixtureText) !== 432 ||
   sha(earlier) !== protocol.recoverySha256) throw Error("Immutable O105 fixtures mismatch");
const backup = JSON.parse(fixtureText), ownedParent = await fs.realpath(parent);
if ((await fs.readdir(ownedParent)).length) throw Error("Owned parent must be fresh/empty");
const artifact = path.join(path.dirname(output), protocol.fixture);
await fs.writeFile(artifact, fixtureText, { flag: "wx", mode: 256 });
const report = { kind: protocol.kind, release, fixtureSha256: sha(fixtureText), cases: [] };
const reservation = await fs.open(output, "wx", 384);
await reservation.close();
let context, manager, peer, record, phase = "setup";
const dialogs = [];
const overallDeadline = Date.now() + protocol.limits.overallMs;
const watchdog = setTimeout(() => {
  report.expired = true;
  void context?.close().catch(() => {
  });
}, protocol.limits.overallMs);
async function save() {
  const text = JSON.stringify(report, null, 2) + "\n";
  if (Buffer.byteLength(text) > protocol.limits.rawBytes) throw Error("Raw cap; preceding checkpoint retained");
  await fs.writeFile(output, text);
}
async function bounded(promise) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => {
        record.expired = true;
        reject(Error("Owned operation cap"));
      }, protocol.limits.operationMs);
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
      timer = setTimeout(() => reject(Error("Owned close cap")), protocol.limits.closureMs);
    })]);
    if (owned.pages().length) throw Error("Owned pages remain");
    record.closed = true;
    context = void 0;
  } finally {
    clearTimeout(timer);
  }
}
async function ready() {
  await manager.getByRole("button", { name: "Export backup", exact: true }).waitFor();
  await manager.getByRole("button", { name: "Import backup", exact: true }).waitFor();
}
async function clear() {
  await manager.evaluate(() => {
    window.observerReceipts = [];
    window.observerGestures = [];
  });
}
const identity = () => manager.evaluate(() => ({ documentId: window.o106DocumentId, url: location.href }));
async function snapshot(label) {
  await settle(manager);
  const prompts = await send(peer, { type: "PROMPTS_LIST" }), settings = await send(peer, { type: "SETTINGS_GET" }), raw = await bounded(nativeSnapshot(peer)), storage = await peer.evaluate(() => chrome.storage.local.get(null));
  const peerGuard = await peer.evaluate(() => ({ intact: observerGuard.intact(), calls: [...observerGuard.calls] }));
  const ui = await manager.evaluate(() => {
    const dialog = document.querySelector("dialog[open]"), heading = dialog ? [...dialog.querySelectorAll("h2")].find((e) => e.textContent.trim() === "Backup file") : null, terms = dialog ? Object.fromEntries([...dialog.querySelectorAll("dt")].map((e) => [e.textContent, e.nextElementSibling?.textContent])) : {};
    const buttons = dialog ? [...dialog.querySelectorAll("button")] : [];
    const triggerInput = document.querySelector('[aria-label="PromptDeck trigger"]'), triggerBox = triggerInput?.getBoundingClientRect();
    const triggerVisible = Boolean(triggerBox &&
       triggerBox.width > 0 &&
       triggerBox.height > 0 &&
       triggerBox.top >= 0 &&
       triggerBox.bottom <= innerHeight &&
       triggerBox.left >= 0 &&
       triggerBox.right <= innerWidth);
    const lossNotices=[...document.querySelectorAll('p,[role="alert"],[role="status"]')]
      .filter(el=>/could not be confirmed|unconfirmed|not confirmed/i.test(el.textContent.trim()))
      .map(el=>{
        const text=el.textContent.trim(),rect=el.getBoundingClientRect(),style=getComputedStyle(el);
        const range=document.createRange();range.selectNodeContents(el);
        const textRects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom}));range.detach();
        const clipping=[{left:0,top:0,right:innerWidth,bottom:innerHeight,clipX:true,clipY:true}];
        for(let ancestor=el;ancestor;ancestor=ancestor.parentElement){const s=getComputedStyle(ancestor),clipX=/(auto|scroll|hidden|clip)/.test(s.overflowX),clipY=/(auto|scroll|hidden|clip)/.test(s.overflowY);if(clipX||clipY){const b=ancestor.getBoundingClientRect();clipping.push({left:b.left+ancestor.clientLeft,top:b.top+ancestor.clientTop,right:b.left+ancestor.clientLeft+ancestor.clientWidth,bottom:b.top+ancestor.clientTop+ancestor.clientHeight,clipX,clipY});}}
        const visible=rect.width>0&&rect.height>0&&style.visibility!=='hidden'&&style.display!=='none'&&textRects.length>0&&textRects.every(r=>clipping.every(c=>(!c.clipX||(r.left>=c.left-1&&r.right<=c.right+1))&&(!c.clipY||(r.top>=c.top-1&&r.bottom<=c.bottom+1))));
        return {text,visible,role:el.getAttribute('role'),textRects,clipping};
      });
    const value = (label2) => document.querySelector('[aria-label="' + label2 + '"]')?.value;
    return {
      documentId: window.o106DocumentId,
      url: location.href,
      text: document.body.innerText,
      trigger: value("PromptDeck trigger"),
      triggerVisible,
      lossNotices,
      editor: {
        title: value("Prompt title"),
        command: value("Command"),
        content: value("Prompt content"),
        note: value("Changelog"),
        minor: [...document.querySelectorAll("label")].find((el) => el.textContent.trim() === "Minor edit without version")?.querySelector("input")?.checked
      },
      dialog: dialog ? {
        text: dialog.innerText,
        filename: heading?.nextElementSibling?.textContent,
        prompts: Number(terms.Prompts),
        settings: terms.Settings,
        restoreButtons: buttons.filter((b) => b.textContent.trim() === "Restore settings").length,
        restoreEnabled: buttons.some(b=>b.textContent.trim()==='Restore settings'&&!b.disabled),
        busy: dialog.getAttribute('aria-busy')==='true'||buttons.some(b=>/^(Importing|Restoring)(…|\.\.\.)?$/.test(b.textContent.trim())),
        cancelButtons: buttons.filter((b) => b.textContent.trim() === "Cancel").length,
        applyButtons: buttons.filter((b) => b.textContent.trim() === "Apply import").length
      } : null,
      receipts: structuredClone(observerReceipts),
      gestures: structuredClone(observerGestures),
      guard: { intact: observerGuard.intact(), calls: [...observerGuard.calls] }
    };
  });
  const state = { label, prompts, settings, raw, storage, peerGuard, ui };
  record.states.push(state);
  return state;
}
async function choose(file = { path: artifact, sha256: protocol.fixtureSha256 }) {
  if (sha(await fs.readFile(file.path)) !== file.sha256) throw Error("Actual file bytes changed");
  const mainBefore = await identity(), start = await manager.evaluate(() => o106FileReads.length), pending = manager.waitForEvent("filechooser", { timeout: protocol.limits.operationMs });
  await manager.getByRole("button", { name: "Import backup", exact: true }).click();
  const chooser = await pending, mainAfterChooser = await identity(), element = chooser.element();
  const input = await element.evaluate((el) => ({
    tag: el.tagName,
    type: el.type,
    accept: el.accept,
    multiple: el.multiple,
    connected: el.isConnected,
    sameInput: el === document.querySelector('input[type="file"]'),
    ownerDocumentMatches: el.ownerDocument === document,
    ownerUrl: el.ownerDocument.URL
  }));
  input.ownerFrameIsMain = await element.ownerFrame() === manager.mainFrame();
  const choice = {
    input,
    multiple: chooser.isMultiple(),
    mainBefore,
    mainAfterChooser,
    path: file.path,
    sha256: file.sha256
  };
  record.choices.push(choice);
  if (!equal(mainBefore, mainAfterChooser) ||
     mainBefore.url !== record.managerUrl ||
     input.ownerUrl !== record.managerUrl ||
     !input.ownerFrameIsMain ||
     !input.connected ||
     !input.sameInput ||
     !input.ownerDocumentMatches) throw Error("Chooser ownership changed");
  await chooser.setFiles(file.path);
  await manager.waitForFunction((start2) => o106FileReads.length > start2 &&
     o106FileReads.at(-1).completedAt, start);
  await settle(manager);
  choice.mainAfterRead = await identity();
  if (!equal(choice.mainAfterRead, mainBefore)) throw Error("Document drift during file read");
  record.fileReads.push(...await manager.evaluate((start2) => structuredClone(o106FileReads.slice(start2)), start));
  await manager.locator("dialog[open]").waitFor();
}
try {
  for (const id of protocol.cases) {
    record = {
      id,
      profilePath: path.join(ownedParent, "o106-" + id),
      states: [],
      choices: [],
      fileReads: [],
      fixtureText,
      errors: [],
      unexpectedDialogs: [],
      blockedRequests: []
    };
    report.cases.push(record);
    record.deadlineAt = Math.min(overallDeadline, Date.now() + protocol.limits.caseMs);
    await save();
    const timer = setTimeout(() => {
      record.expired = true;
      void context?.close().catch(() => {
      });
    }, Math.max(1, record.deadlineAt - Date.now()));
    try {
      const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt: record.deadlineAt, overallDeadlineAt: overallDeadline });
      if (budget <= 0) throw Error("No launch budget");
      context = await chromium.launchPersistentContext(record.profilePath, {
        headless: true,
        executablePath: release.executable,
        timeout: budget,
        permissions: [],
        viewport: protocol.viewport,
        args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`]
      });
      await registerAndCheckLaunch(context, record, {
        now: Date.now,
        caseDeadlineAt: record.deadlineAt,
        overallDeadlineAt: overallDeadline,
        caseExpired: () => Boolean(record.expired),
        overallExpired: () => Boolean(report.expired)
      }, closeOwned);
      await installObservers(context);
      await context.addInitScript(() => {
        window.o106DocumentId = crypto.randomUUID();
        window.o106FileReads = [];
        const native = File.prototype.text;
        File.prototype.text = function(...args) {
          const item = { name: this.name, bytes: this.size, startedAt: Date.now() };
          o106FileReads.push(item);
          return native.apply(this, args).then((text) => {
            item.text = text;
            item.completedAt = Date.now();
            return text;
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
            const entry = { type: dialog.type(), message: dialog.message(), handled: false, phase };
            if (id === "empty" &&
               name === "manager" &&
               phase === "delete" &&
               entry.type === "confirm" &&
               entry.message === protocol.deleteQuestion &&
               !record.deletion) {
              record.deletion = entry;
              await dialog.accept();
              entry.handled = true;
            } else {
              record.unexpectedDialogs.push(entry);
              await dialog.dismiss();
              entry.handled = true;
            }
          })();
          dialogs.push(work);
        });
        await tab.goto(record.managerUrl);
        await tab.getByLabel("Prompt title", { exact: true }).waitFor();
        record[name + "Guard"] = await guardPreflight(tab);
        return tab;
      }
      manager = await page("manager");
      peer = await page("peer");
      await ready();
      phase = "setup";
      const start = await manager.evaluate(() => observerReceipts.length);
      await manager.getByLabel("PromptDeck trigger", { exact: true }).fill(protocol.currentTrigger);
      await manager.waitForFunction(({ start: start2, trigger }) => observerReceipts.slice(start2).some((r) => r.message.type === "SETTINGS_SAVE" &&
         r.reply?.ok &&
         r.reply.data.trigger === trigger), { start, trigger: protocol.currentTrigger });
      const writes = await manager.evaluate((start2) => observerReceipts.slice(start2).filter((r) => r.message.type === "SETTINGS_SAVE"), start);
      if (writes.length !== 1) throw Error("Expected one current-settings acknowledgement");
      record.currentSettingsReceipt = writes[0];
      if (id === "empty") {
        record.preDelete = await snapshot("preDelete");
        await clear();
        phase = "delete";
        await manager.getByRole("button", { name: "Delete all library prompts", exact: true }).click();
        await bounded(Promise.all(dialogs));
        await manager.waitForFunction(() => observerReceipts.some((r) => r.message.type === "PROMPTS_REPLACE_ALL" &&
           r.reply?.ok));
        phase = "observe";
        record.deleteWrites = await manager.evaluate(() => observerReceipts.filter((r) => !["PROMPTS_LIST", "SETTINGS_GET"].includes(r.message.type)));
      } else await peer.evaluate(({ key, text }) => chrome.storage.local.set({ [key]: text }), { key: safetyKey, text: earlier });
      await clear();
      if (id === "populated") {
        const bankPath = path.join(path.dirname(output), "populated-bank.json");
        await fs.writeFile(bankPath, earlier, { flag: "wx", mode: 256 });
        const before = await snapshot("bankBefore");
        await choose({ path: bankPath, sha256: protocol.recoverySha256 });
        const preview = await snapshot("bankPreview");
        if (preview.ui.dialog?.filename !== "populated-bank.json" ||
           preview.ui.dialog.prompts !== JSON.parse(earlier).data.prompts.length) throw Error("Populated bank preview control failed");
        const bankCancel = manager.locator("dialog[open]").getByRole("button", { name: "Cancel", exact: true });
        if (await bankCancel.count() !== 2) throw Error("Bank Cancel pair differs");
        await bankCancel.first().click();
        await manager.locator("dialog[open]").waitFor({ state: "detached" });
        const cancelled = await snapshot("bankCancelled");
        record.bankControl = { before, preview, cancelled, choice: record.choices.pop(), read: record.fileReads.pop() };
        await clear();
      }
      record.before = await snapshot("before");
      if (id === "empty" &&
         record.before.prompts.length ||
         id === "populated" &&
         !record.before.prompts.length) throw Error("Profile setup mismatch");
      await choose();
      record.preview = await snapshot("preview");
      await save();
      const cancels = manager.locator("dialog[open]").getByRole("button", { name: "Cancel", exact: true });
      const count = await cancels.count();
      if (count !== 2) throw Error("Expected top/bottom Cancel pair");
      record.cancelSelection = { matchCount: count, selectedIndex: 0 };
      await cancels.first().click();
      await manager.locator("dialog[open]").waitFor({ state: "detached" });
      record.cancelled = await snapshot("cancelled");
      await choose();
      record.confirmedPreview = await snapshot("confirmedPreview");
      record.lossCalibration=await manager.evaluate(installLostAckObserver,{settings:backup.data.settings,transientMessage:protocol.transientMessage});
      await manager.evaluate(()=>{window.restoreTransport.armed=true;});
      record.restoreStartedAt=Date.now();
      await manager.getByRole('button',{name:'Restore settings',exact:true}).click();
      await manager.waitForFunction(()=>window.restoreTransport.injections[0]?.callbackReturnedAt&&window.restoreTransport.injections[0].getterReads===1&&!window.restoreTransport.fault);
      record.injectedObservedAt=Date.now();
      await manager.waitForTimeout(protocol.retryWindowMs);
      await settle(manager);
      record.retryObservedUntil=Date.now();
      record.afterLoss=await snapshot('afterLoss');
      record.transport=await manager.evaluate(()=>window.restoreTransport.snapshot());
      record.readback=await snapshot('deliberateReadback');
      record.transportAfterRead=await manager.evaluate(()=>window.restoreTransport.snapshot());
      await save();
      await manager.reload();
      await ready();
      await guardPreflight(manager);
      await manager.waitForFunction((trigger) => document.querySelector('[aria-label="PromptDeck trigger"]')?.value === trigger, protocol.restoredTrigger);
      await manager.getByLabel("PromptDeck trigger", { exact: true }).scrollIntoViewIfNeeded();
      record.reloaded = await snapshot("reloaded");
      record.assessment = assess(record, protocol, backup, earlier);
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
      clearTimeout(timer);
      try {
        await closeOwned();
      } catch (error) {
        record.cleanupError = String(error);
      }
      if (!context &&
         record.closed &&
         record.closeEvent) try {
        await fs.rm(record.profilePath, { recursive: true, force: true });
        record.profileRemoved = true;
      } catch (error) {
        record.cleanupError = String(error);
      }
      record.finalizedAt = Date.now();
      record.expired ||= record.finalizedAt >= record.deadlineAt;
      record.passed = finalize(record);
      await save();
    }
    if (!record.passed) break;
  }
} catch (error) {
  report.failure = String(error.stack ?? error);
} finally {
  clearTimeout(watchdog);
  if (context) try {
    await closeOwned();
  } catch (error) {
    report.cleanupError = String(error);
  }
  report.passed = report.cases.length === protocol.cases.length &&
     report.cases.every((r) => r.passed) &&
     !report.failure &&
     !report.expired &&
     !report.cleanupError;
  await save();
}
console.log(JSON.stringify({
  passed: report.passed,
  cases: report.cases.map((r) => ({ id: r.id, passed: r.passed, assessment: r.assessment, failure: r.failure }))
}));
