import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual as equal } from "node:util";
import { chromium } from "playwright-core";
import { verifyRelease, sha } from "../../popup-library-readiness-discovery-v1/preflight.mjs";
import { remainingLaunchBudget, registerAndCheckLaunch } from "../../popup-library-readiness-discovery-v1/launch-budget.mjs";
import { installObservers, guardPreflight, send as nativeSend, settle, selectCommand } from "../../dirty-saved-new-discovery-v1/helpers.mjs";
import { assessImport, assessEdit, assessNegative, negativeCases, exactState, finalizeRun } from "./gates.mjs";
const [releaseFile, output, profileParent] = process.argv.slice(2);
if (!output || !profileParent)
  throw Error("EXACT_RELEASE NEW_RAW_JSON OWNED_PROFILE_PARENT required");
const supplied = JSON.parse(await fs.readFile(releaseFile));
if (supplied.runtimeAuthorized !== true)
  throw Error("Separate explicit runtime release required");
const frozen = JSON.parse(await fs.readFile(new URL("./containment-freeze.json", import.meta.url)));
if (!equal(supplied.observerHashes, frozen.fileHashes))
  throw Error("Exact full frozen observer map required");
const release = await verifyRelease(supplied), f = JSON.parse(await fs.readFile(new URL("./fixture.json", import.meta.url)));
for (const [relative, hash] of Object.entries(supplied.observerHashes || {}))
  if (sha(await fs.readFile(relative)) !== hash)
    throw Error("Observer hash mismatch " + relative);
for (const relative of ["src/shared/models/prompt.ts", "src/shared/models/messages.ts", "src/background/index.ts", "src/options/PromptEditor.tsx", "src/options/main.tsx", "src/shared/storage/promptRepository.ts", "src/shared/backup/validateBackup.ts", "src/shared/versioning/versionService.ts"])
  if (!supplied.sourceHashes?.[relative])
    throw Error("Missing released source hash " + relative);
for (const [relative, hash] of Object.entries(supplied.sourceHashes || {})) {
  const committed = execFileSync("git", ["show", release.revision + ":" + relative]);
  if (sha(committed) !== hash || !committed.equals(await fs.readFile(path.join(release.source, relative))))
    throw Error("Source/hash mismatch " + relative);
}
for (const [relative, hash] of [["src/options/index.html", supplied.optionsHtmlSha256], ["src/popup/index.html", supplied.popupHtmlSha256]])
  if (sha(await fs.readFile(path.join(release.dist, relative))) !== hash)
    throw Error("HTML hash mismatch");
const manifestBytes = await fs.readFile(path.join(release.dist, "manifest.json"));
const manifest = JSON.parse(manifestBytes);
const workerRelative = manifest.background?.service_worker;
if (!/^[a-f0-9]{64}$/.test(supplied.manifestSha256 || "") || !/^[a-f0-9]{64}$/.test(supplied.backgroundSha256 || "") || typeof workerRelative !== "string") throw Error("Exact manifest/background release required");
const workerPath = path.resolve(release.dist, workerRelative);
if (!workerPath.startsWith(release.dist + path.sep) || sha(manifestBytes) !== supplied.manifestSha256 || sha(await fs.readFile(workerPath)) !== supplied.backgroundSha256) throw Error("Packaged background identity mismatch");
const packagedWorker = { manifestSha256: supplied.manifestSha256, path: workerRelative, backgroundSha256: supplied.backgroundSha256 };
const ownedParent = await fs.realpath(profileParent);
if ((await fs.readdir(ownedParent)).length)
  throw Error("Owned profile parent must be empty");
const reservation = await fs.open(output, "wx", 384);
await reservation.close();
const temporary = await fs.mkdtemp(path.join(ownedParent, "pd096-independent-"));
const ownedProfile = path.join(temporary, "profile");
const report = {
  kind: "synthetic-independent-absent-ancestor-annotation-restore",
  release,
  fixtureSha256: sha(await fs.readFile(new URL("./fixture.json", import.meta.url))),
  states: [],
  negatives: [],
  errors: [],
  dialogs: [],
  blockedRequests: [],
  cleanup: {},
  packagedWorker,
  ownedProfile
};
let context, page, peer;
const deadline = Date.now() + f.limits.overallMs;
const watchdog = setTimeout(() => {
  report.overallExpired = true;
  void context?.close().catch(() => {
  });
}, f.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(report, null, 2) + "\n";
  if (report.rawCapExceeded || Buffer.byteLength(bytes) > f.limits.rawBytes) {
    report.rawCapExceeded = true;
    const prior = await fs.readFile(output);
    const receipt = {
      kind: "bounded-raw-output-fault",
      error: "Raw receipt cap exceeded",
      preservedRawSha256: sha(prior),
      preservedRawBytes: prior.length,
      cleanup: report.cleanup,
      validity: report.validity || null,
      passed: false
    };
    if (!report.limitReceiptCreated) {
      const reservation2 = await fs.open(output + ".limit.json", "wx", 384);
      await reservation2.close();
      report.limitReceiptCreated = true;
    }
    await fs.writeFile(output + ".limit.json", JSON.stringify(receipt, null, 2) + "\n");
    if (!report.validity) throw Error("Raw cap; preceding checkpoint and bounded fault receipt preserved");
    return;
  }
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context)
    return;
  const owned = context;
  let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error("Owned closure cap")), f.limits.closureMs);
    })]);
    if (owned.pages().length)
      throw Error("Owned pages remain");
    context = void 0;
    report.cleanup.closed = true;
  } finally {
    clearTimeout(timer);
  }
}
async function bounded(promise) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => {
        report.operationCapObserved = true;
        reject(Error("Owned operation cap"));
      }, f.limits.operationMs);
    })]);
  } finally {
    clearTimeout(timer);
  }
}
const send = (...args) => bounded(nativeSend(...args));
async function snapshot(label, keep = true) {
  const prompts = await send(peer, {
    type: "PROMPTS_LIST"
  }), settings = await send(peer, {
    type: "SETTINGS_GET"
  });
  const raw = await bounded(peer.evaluate(async () => {
    const preferences = await chrome.storage.local.get(["promptdeck.settings", "promptdeck:last-pre-import-backup"]);
    const data = await new Promise((resolve, reject) => {
      const request = indexedDB.open("PromptDeckDB");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result, tx = db.transaction(["prompts", "meta"], "readonly"), out = {};
        const p = tx.objectStore("prompts").getAll(), m = tx.objectStore("meta").getAll();
        p.onsuccess = () => {
          out.prompts = p.result;
          out.ownShapes = p.result.map((row) => ({
            id: row.id,
            ownKeys: Object.keys(row).sort(),
            undefinedKeys: Object.keys(row).filter((k) => row[k] === void 0).sort()
          }));
          out.versionShapes = p.result.map((row) => ({
            id: row.id,
            versions: row.versions.map((v) => ({
              id: v.id,
              ownKeys: Object.keys(v).sort(),
              undefinedKeys: Object.keys(v).filter((k) => v[k] === void 0).sort()
            }))
          }));
        };
        m.onsuccess = () => out.meta = m.result;
        tx.oncomplete = () => {
          db.close();
          resolve(out);
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
    return {
      ...data,
      preferences,
      guard: {
        intact: observerGuard.intact(),
        calls: [...observerGuard.calls]
      }
    };
  }));
  const ui = await page.evaluate(() => ({
    text: document.body.innerText,
    dialog: document.querySelector("dialog[open]")?.innerText || "",
    terms: Object.fromEntries([...document.querySelectorAll("dialog[open] dt")].map((e) => [e.textContent.trim(), e.nextElementSibling?.textContent.trim()])),
    selectedModes: [...document.querySelectorAll("dialog[open] button")].filter((b) => b.classList.contains("ring-4") || b.getAttribute("aria-pressed") === "true").map((b) => b.querySelector("strong")?.textContent.trim()).filter(Boolean),
    title: document.querySelector('[aria-label="Prompt title"]')?.value,
    content: document.querySelector('[aria-label="Prompt content"]')?.value,
    receipts: structuredClone(observerReceipts),
    gestures: structuredClone(observerGestures),
    guard: {
      intact: observerGuard.intact(),
      calls: [...observerGuard.calls]
    }
  }));
  const peerObservation = await peer.evaluate(() => ({
    receiptCount: observerReceipts.length,
    guard: { intact: observerGuard.intact(), calls: [...observerGuard.calls] }
  }));
  const s = {
    peer: peerObservation,
    label,
    prompts,
    settings,
    raw,
    ui
  };
  if (keep) report.states.push(s);
  return s;
}
try {
  await save();
  const launchBudget = remainingLaunchBudget({
    now: Date.now(),
    caseDeadlineAt: deadline,
    overallDeadlineAt: deadline
  });
  context = await chromium.launchPersistentContext(ownedProfile, {
    headless: true,
    executablePath: release.executable,
    timeout: launchBudget,
    permissions: [],
    acceptDownloads: true,
    viewport: {
      width: 1280,
      height: 900
    },
    args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`]
  });
  await registerAndCheckLaunch(context, report, {
    now: Date.now,
    caseDeadlineAt: deadline,
    overallDeadlineAt: deadline,
    caseExpired: () => Boolean(report.overallExpired),
    overallExpired: () => Boolean(report.overallExpired)
  }, closeOwned);
  await installObservers(context);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker", {
    timeout: 1e4
  }), origin = "chrome-extension://" + new URL(worker.url()).host;
  await context.route("**/*", (route) => {
    if (route.request().url().startsWith(origin + "/"))
      return route.continue();
    report.blockedRequests.push(route.request().url());
    return route.abort();
  });
  async function open(name) {
    const p = await context.newPage();
    p.setDefaultTimeout(f.limits.operationMs);
    p.on("pageerror", (e) => report.errors.push({
      name,
      error: String(e)
    }));
    p.on("dialog", async (d) => {
      report.dialogs.push({
        name,
        type: d.type(),
        message: d.message()
      });
      await d.dismiss();
    });
    await p.goto(origin + "/" + release.optionsPage);
    await p.getByLabel("Prompt title", {
      exact: true
    }).waitFor();
    report[name + "Guard"] = await guardPreflight(p);
    return p;
  }
  peer = await open("peer");
  await send(peer, {
    type: "PROMPTS_LIST"
  });
  await send(peer, {
    type: "PROMPTS_REPLACE_ALL",
    prompts: [f.incumbent]
  });
  await send(peer, {
    type: "SETTINGS_SAVE",
    settings: f.settings
  });
  page = await open("importer");
  const before = await snapshot("before-file");
  if (!exactState(before, [f.incumbent], f.settings))
    throw Error("Exact complete fixture seed failed");
  await page.evaluate(() => {
    window.observerReceipts = [];
    window.observerGestures = [];
    window.fileReads = [];
    const native = File.prototype.text;
    File.prototype.text = function(...args) {
      const r = {
        name: this.name,
        size: this.size
      };
      fileReads.push(r);
      return native.apply(this, args).then((bytes) => {
        r.complete = true;
        return bytes;
      }, (e) => {
        r.error = String(e);
        throw e;
      });
    };
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: f.fileName,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(f.backup))
  });
  await page.waitForFunction(() => fileReads.some((r) => r.complete || r.error));
  report.fileReads = await page.evaluate(() => structuredClone(fileReads));
  try {
    await page.locator("dialog[open]").waitFor();
    await page.getByRole("button", {
      name: /Merge safely/
    }).click();
    report.preview = await snapshot("actual-merge-safe-preview");
    await page.getByRole("button", {
      name: "Apply import",
      exact: true
    }).click();
    await page.waitForFunction(() => observerReceipts.some((r) => r.message.type === "PROMPTS_REPLACE_ALL" && Object.hasOwn(r, "reply")));
    await settle(page);
  } catch (error) {
    report.importSetupFault = String(error);
  }
  const imported = await snapshot("after-import-attempt");
  report.importAssessment = assessImport({
    imported,
    preview: report.preview,
    fileReads: report.fileReads
  }, f);
  await save();
  const incoming = f.backup.data.prompts[0];
  if (report.importAssessment.passed) {
    try {
      await selectCommand(page, incoming.command);
      await page.waitForFunction((command) => document.querySelector('[aria-label="Command"]')?.value === command, incoming.command.slice(1));
      const selected = await snapshot("exact-restored-selection");
      if (!equal(selected.prompts.find((p) => p.id === incoming.id), incoming) || selected.ui.content !== incoming.body)
        throw Error("Restored selection mismatch");
      const receiptStart = selected.ui.receipts.length;
      await page.getByLabel("Prompt content", {
        exact: true
      }).fill(f.authoredContent);
      await page.getByLabel("Changelog", {
        exact: true
      }).fill(f.authoredNote);
      await page.getByLabel("Minor edit without version", {
        exact: true
      }).uncheck();
      await page.getByRole("button", {
        name: "Save",
        exact: true
      }).click();
      await page.waitForFunction((start) => observerReceipts.slice(start).some((r) => r.message.type === "PROMPTS_SAVE" && Object.hasOwn(r, "reply")), receiptStart);
      await settle(page);
      const saved = await snapshot("normal-nonminor-save-acknowledged"), saveReceipts = saved.ui.receipts.slice(receiptStart).filter((r) => r.message.type === "PROMPTS_SAVE");
      report.saveReceipts = saveReceipts;
      await page.reload();
      await page.getByLabel("Prompt title", {
        exact: true
      }).waitFor();
      await guardPreflight(page);
      await selectCommand(page, incoming.command);
      await page.waitForFunction((command) => document.querySelector('[aria-label="Command"]')?.value === command, incoming.command.slice(1));
      const reloaded = await snapshot("normal-save-reloaded");
      if (!await page.getByRole("button", {
        name: "Export backup",
        exact: true
      }).isVisible())
        await page.getByRole("button", {
          name: "Workspace & backups",
          exact: true
        }).click();
      const downloadPromise = page.waitForEvent("download", {
        timeout: f.limits.operationMs
      });
      await page.getByRole("button", {
        name: "Export backup",
        exact: true
      }).click();
      const download = await downloadPromise, bytes = await fs.readFile(await download.path());
      report.export = {
        name: download.suggestedFilename(),
        sha256: sha(bytes),
        bytes: bytes.length,
        backup: JSON.parse(bytes)
      };
      report.editAssessment = assessEdit({
        imported,
        saved,
        reloaded,
        saveReceipts,
        exported: report.export.backup
      }, f);
    } catch (error) {
      report.editFault = String(error.stack ?? error);
    }
  } else
    report.editSkipped = "Import not acknowledged/exact; preserves baseline rejection without waiting for unavailable editor target";
  for (const test of negativeCases(f.incumbent)) {
    if (Date.now() >= deadline)
      throw Error("Overall cap before negative " + test.id);
    const n = {
      id: test.id,
      expectedError: test.expectedError
    };
    report.negatives.push(n);
    try {
      n.before = await snapshot("before-" + test.id, false);
      const message = structuredClone(test.message);
      if (message.type === "PROMPTS_REPLACE_ALL" && test.malformedExpectedReplacement) {
        message.prompts = n.before.prompts;
        message.expectedPrompts = n.before.prompts.map((p) => p.id === f.incumbent.id ? test.message.expectedPrompts[0] : p);
      } else if (message.type === "PROMPTS_REPLACE_ALL") {
        message.expectedPrompts = n.before.prompts;
        message.prompts = n.before.prompts.map((p) => p.id === f.incumbent.id ? test.message.prompts[0] : p);
      }
      n.message = message;
      n.reply = await bounded(peer.evaluate((message2) => chrome.runtime.sendMessage(message2), message));
      n.after = await snapshot("after-" + test.id, false);
      n.actualMutations = await bounded(peer.evaluate((start) => observerReceipts.slice(start).filter((receipt) => ["PROMPTS_SAVE", "PROMPTS_REPLACE_ALL", "PROMPTS_DELETE", "SETTINGS_SAVE", "PROMPTS_RECORD_USAGE"].includes(receipt.message.type)), n.before.peer.receiptCount));
      n.assessment = assessNegative(n);
      await save();
      if (!equal(n.before.raw, n.after.raw)) {
        report.negativesStopped = "Unexpected durable mutation; later negatives not scored";
        break;
      }
    } catch (error) {
      n.fault = String(error.stack ?? error);
      report.negativesStopped = "Operation fault; later negatives not scored";
      break;
    }
  }
  report.guards = [...report.states, ...report.negatives.flatMap((n) => [n.before, n.after].filter(Boolean))].every((s) => s.ui.guard.intact && s.ui.guard.calls.length === 0 && s.raw.guard.intact && s.raw.guard.calls.length === 0) && report.errors.length === 0 && report.dialogs.length === 0 && report.blockedRequests.length === 0;
  report.complete = report.negatives.length === 22 && !report.negativesStopped && report.negatives.every((n) => n.assessment);
} catch (error) {
  report.observerFailure = String(error.stack ?? error);
} finally {
  report.executionExpired = Boolean(report.overallExpired || Date.now() >= deadline);
  clearTimeout(watchdog);
  try {
    await closeOwned();
  } catch (error) {
    report.cleanup.error = String(error);
  }
  if (report.cleanup.closed) {
    try {
      await fs.rm(temporary, { recursive: true, force: true });
      report.cleanup.profilesRemoved = true;
    } catch (error) {
      report.cleanup.error = String(error);
    }
  }
  report.validity = finalizeRun(report);
  report.passed = report.validity.passed;
  await save();
}
console.log(JSON.stringify({
  passed: report.passed,
  validity: report.validity,
  import: report.importAssessment,
  edit: report.editAssessment,
  negativeCases: report.negatives.length,
  negativePasses: report.negatives.filter((n) => n.assessment?.passed).length,
  guards: report.guards,
  fault: report.observerFailure,
  editFault: report.editFault,
  cleanup: report.cleanup
}));
