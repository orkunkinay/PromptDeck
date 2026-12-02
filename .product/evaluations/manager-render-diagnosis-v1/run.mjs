import fs from "node:fs/promises";
import path from "node:path";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { chromium } from "playwright-core";
import { makeLibrary } from "../sidebar-rendering-v1/fixtures.mjs";
import { installGuards, verifyGuards, measureReveal, attributeReveal } from "./observer.mjs";
import { readPackage, servePackage, installRuntime, setMissingQuery, hash } from "./setup.mjs";
import { timingGate, attributionGate } from "./gates.mjs";
import { openTrace } from "./trace.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const frozenHashes = {
  "protocol.json": "e6c572860e88aaee5cff93663f1af1db63f1253bcbe49d359bea49d0b8575b81",
  "observer.mjs": "126388262bc05def1f3c611c7bf2a0758eb06bf89e69a0e1af08215fdae3a2ed"
};

async function executableHash(file) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest("hex");
}

export async function main(args) {
  const [distArgument, revision, outputArgument] = args;
  if (!distArgument || !revision || !outputArgument) throw new Error("Usage: node run.mjs EXACT_DIST EXACT_REVISION NEW_OUTPUT_DIRECTORY");
  const dist = path.resolve(distArgument);
  const output = path.resolve(outputArgument);
  const protocol = JSON.parse(await fs.readFile(path.join(here, "protocol.json"), "utf8"));
  if (revision !== protocol.sourceRevision) throw new Error("The requested revision differs from the frozen accepted source");
  await fs.mkdir(output);
  const started = performance.now();
  const deadline = started + protocol.caps.totalWallSeconds * 1000;
  const report = {
    kind: "synthetic-manager-reveal-diagnostic", sourceRevision: revision,
    sourceDist: "${SOURCE}", protocolCommit: "94694e14615e8923353683afff0a8af7cbfc6878",
    status: "incomplete", productAcceptance: false, runs: [], cells: {}, traceBytes: 0,
    controls: { headless: true, persistentProfile: false, grantedPermissions: [], osInput: false, osFocus: false, clipboardBackend: false },
    cleanup: {}, provenance: {}
  };
  let browser;
  let launchPromise;
  let host;
  let current;
  let trace;
  let traceEvents;
  const traceBudget = { bytes: 0 };
  let rejectStop;
  const stop = new Promise((_resolve, reject) => { rejectStop = reject; });
  stop.catch(() => {});
  const sanitize = value => String(value).replaceAll(here, "${SUITE}").replaceAll(dist, "${SOURCE}")
    .replaceAll(chromium.executablePath(), "${BROWSER_EXECUTABLE}");
  const fail = error => {
    report.stopReason ||= { kind: "fault", message: sanitize(error) };
    rejectStop(error);
  };
  const watchdog = setTimeout(() => {
    fail(new Error("Frozen total wall-time cap reached"));
    void browser?.close().catch(() => {});
  }, protocol.caps.totalWallSeconds * 1000);

  async function bounded(promise, milliseconds, label) {
    let timer;
    const remaining = Math.min(milliseconds, deadline - performance.now());
    if (!(remaining > 0)) throw new Error(`Total cap reached before ${label}`);
    try {
      return await Promise.race([promise, stop, new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} exceeded its frozen bound`)), remaining);
      })]);
    } finally { clearTimeout(timer); }
  }

  async function save() {
    report.elapsedMs = performance.now() - started;
    report.traceBytes = traceBudget.bytes;
    await fs.writeFile(path.join(output, "results.json.tmp"), `${JSON.stringify(report, null, 2)}\n`);
    await fs.rename(path.join(output, "results.json.tmp"), path.join(output, "results.json"));
  }

  async function closeBrowser() {
    if (launchPromise) {
      try { browser = browser || await launchPromise; } catch { /* A failed launch has no returned browser. */ }
      launchPromise = undefined;
    }
    if (!browser) return;
    const owned = browser;
    let timer;
    try {
      await Promise.race([owned.close(), new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("Owned browser close did not settle within five seconds")), 5000);
      })]);
      if (owned.isConnected()) throw new Error("Owned browser remains connected after close");
      browser = undefined;
      if (current) current.browserClosed = true;
    } finally { clearTimeout(timer); }
  }

  try {
    for (const [name, digest] of Object.entries(frozenHashes)) {
      if (hash(await fs.readFile(path.join(here, name))) !== digest) throw new Error(`Frozen observer/protocol changed: ${name}`);
    }
    const fixtureFile = path.resolve(here, protocol.fixture);
    if (hash(await fs.readFile(fixtureFile)) !== protocol.fixtureSha256) throw new Error("Frozen 014 fixture generator changed");
    report.provenance.files = Object.fromEntries(await Promise.all([
      "protocol.json", "observer.mjs", "run.mjs", "setup.mjs", "gates.mjs", "trace.mjs"
    ].map(async name => [name, hash(await fs.readFile(path.join(here, name)))])));
    report.provenance.fixtureGeneratorSha256 = protocol.fixtureSha256;
    report.provenance.executableSha256 = await executableHash(chromium.executablePath());
    if (report.provenance.executableSha256 !== protocol.browser.executableSha256) throw new Error("Pinned browser executable changed");
    const playwright = JSON.parse(await fs.readFile(path.resolve(here, "../../../node_modules/playwright-core/package.json"), "utf8"));
    report.provenance.playwrightVersion = playwright.version;
    if (playwright.version !== protocol.browser.playwrightVersion) throw new Error("Pinned Playwright version changed");
    const packaged = await readPackage(dist, protocol.packageHashes);
    report.provenance.packageManifest = packaged.manifest;
    report.provenance.packageManifestSha256 = packaged.manifestSha256;
    report.provenance.expectedPackageHashes = protocol.packageHashes;
    host = await servePackage(packaged.files);
    await save();

    for (const scenario of protocol.runOrder) {
      if (report.runs.length >= protocol.caps.maxFreshRuns) throw new Error("Fresh-run cap reached");
      current = { ...scenario, errors: [], blockedRequests: [], requestFailures: [], faults: [], status: "incomplete" };
      const record = current;
      report.activeRun = current;
      const prompts = makeLibrary(scenario.size, protocol.minimumDefaultCharacters);
      const expected = [...prompts].sort((left, right) => left.title.localeCompare(right.title)).map(prompt => prompt.command);
      const fixture = protocol.realizedFixtures[scenario.size];
      current.fixtureSha256 = hash(JSON.stringify(prompts));
      current.expectedCommandsSha256 = hash(JSON.stringify(expected));
      current.expectedCommands = expected;
      if (current.fixtureSha256 !== fixture.librarySha256 || current.expectedCommandsSha256 !== fixture.expectedCommandsSha256) throw new Error("Realized fixture differs from frozen hashes");
      const bootstrapDeadline = Math.min(deadline, performance.now() + protocol.caps.bootstrapSecondsPerRun * 1000);
      const bootstrap = (promise, label) => bounded(promise, bootstrapDeadline - performance.now(), label);
      launchPromise = chromium.launch({
        executablePath: chromium.executablePath(), headless: true,
        timeout: Math.max(1, bootstrapDeadline - performance.now())
      });
      browser = await bootstrap(launchPromise, "headless launch");
      current.browserVersion = browser.version();
      if (current.browserVersion !== protocol.browser.declaredVersion) throw new Error("Pinned runtime browser version changed");
      const context = await bootstrap(browser.newContext({ viewport: { width: protocol.viewport.width, height: protocol.viewport.height }, deviceScaleFactor: protocol.viewport.deviceScaleFactor, permissions: [] }), "owned context");
      await bootstrap(context.route("**/*", route => {
        if (route.request().url().startsWith(`${host.origin}/`)) return route.continue();
        record.blockedRequests.push(route.request().url());
        return route.abort();
      }), "loopback-only routing");
      await bootstrap(installGuards(context), "clipboard guard installation");
      await bootstrap(installRuntime(context, prompts), "read-only fixture runtime");
      const page = await bootstrap(context.newPage(), "owned manager page");
      page.setDefaultTimeout(protocol.caps.observedOperationSeconds * 1000);
      page.on("pageerror", error => record.errors.push(sanitize(error)));
      page.on("requestfailed", request => record.requestFailures.push({ url: request.url(), error: request.failure()?.errorText }));
      await bootstrap(page.goto(`${host.origin}/src/options/index.html`, { waitUntil: "load" }), "package load");
      await bootstrap(page.waitForFunction(size => document.querySelectorAll(".pd-sidebar-prompts button").length === size && document.querySelector('[aria-label="Prompt title"]'), scenario.size), "initial fixture render");
      await bootstrap(page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))), "fonts and initial settling");
      current.guardPreflight = await bootstrap(verifyGuards(page), "owned guard preflight");
      current.initial = await bootstrap(page.evaluate(() => ({
        commands: [...document.querySelectorAll(".pd-sidebar-prompts button")].map(row => row.querySelector("div.mt-1")?.textContent.trim()),
        title: document.querySelector('[aria-label="Prompt title"]').value,
        content: document.querySelector('[aria-label="Prompt content"]').value,
        viewport: { width: innerWidth, height: innerHeight, deviceScaleFactor: devicePixelRatio },
        locale: navigator.language, runtime: structuredClone(window.__pd062Runtime)
      })), "initial exact identity");
      if (JSON.stringify(current.initial.commands) !== JSON.stringify(expected) ||
        JSON.stringify(current.initial.viewport) !== JSON.stringify(protocol.viewport) ||
        current.initial.content !== prompts[0].versions[0].content || current.initial.runtime.faults.length) throw new Error("Initial fixture identity, order, viewport or read-only runtime mismatch");
      await bootstrap(setMissingQuery(page, protocol.missingQuery), "matched zero-result state");
      await save();
      let cdp;
      if (scenario.trace) {
        if (report.runs.filter(run => run.trace).length >= protocol.caps.maxTraces) throw new Error("Trace-count cap reached");
        cdp = await bounded(context.newCDPSession(page), 5000, "owned CDP session");
        current.browserProtocol = await bounded(cdp.send("Browser.getVersion"), 5000, "browser protocol version");
        current.traceCategories = await bounded(cdp.send("Tracing.getCategories"), 5000, "trace category capabilities");
        const categories = new Set(current.traceCategories.categories);
        if (protocol.trace.categories.split(",").some(category => !categories.has(category))) throw new Error("A frozen trace category is unavailable");
        current.traceFile = `trace-${scenario.id}.json`;
        trace = openTrace(cdp, path.join(output, current.traceFile), {
          id: scenario.id, sourceRevision: revision, packageManifestSha256: packaged.manifestSha256,
          protocolSha256: frozenHashes["protocol.json"], observerSha256: frozenHashes["observer.mjs"]
        }, protocol.caps, traceBudget, fail);
        traceEvents = trace.events;
        await bounded(cdp.send("Tracing.start", { categories: protocol.trace.categories, transferMode: protocol.trace.transferMode }), 5000, "trace start");
      }
      current.measurement = await bounded(measureReveal(page, protocol.broadQuery, expected, `pd062:${scenario.id}`), protocol.caps.observedOperationSeconds * 1000, "measured reveal");
      if (trace) {
        await bounded(trace.stop(), protocol.caps.traceStopSeconds * 1000, "trace stop");
        current.capture = trace.finish();
        trace = undefined;
        if (!current.capture.usable) throw new Error("Trace is incomplete or reported data loss");
        current.traceSha256 = hash(await fs.readFile(path.join(output, current.traceFile)));
        current.attribution = attributeReveal(traceEvents, `pd062:${scenario.id}`);
        traceEvents = undefined;
        if (Object.values(current.attribution).some(window => !window.conclusive)) throw new Error("Trace marker or synchronous interval attribution is incomplete");
      }
      current.final = await bounded(page.evaluate(() => ({
        title: document.querySelector('[aria-label="Prompt title"]').value,
        content: document.querySelector('[aria-label="Prompt content"]').value,
        runtime: structuredClone(window.__pd062Runtime),
        guardsIntact: window.__pd062Guard.intact(), clipboardCalls: [...window.__pd062Guard.calls]
      })), 5000, "post-window identity and guards");
      const measured = current.measurement;
      current.checks = {
        actualInput: measured.actualInput === protocol.broadQuery && measured.inputAtCapture === protocol.broadQuery && measured.inputEventTrusted === false,
        countAndOrder: measured.rowCount === scenario.size && measured.exactOrder && measured.countReady.childElementCount === scenario.size && measured.countReady.firstTag === "BUTTON" && measured.countReady.lastTag === "BUTTON",
        editorIdentity: current.final.title === current.initial.title && current.final.content === current.initial.content,
        readOnlyRuntime: current.final.runtime.faults.length === 0,
        guards: measured.guardsIntact && current.final.guardsIntact && measured.clipboardCalls.length === 0 && current.final.clipboardCalls.length === 0,
        noPageOrNetworkErrors: current.errors.length === 0 && current.blockedRequests.length === 0 && current.requestFailures.length === 0 && host.errors.length === 0
      };
      if (!Object.values(current.checks).every(Boolean)) throw new Error("Exact correctness or ownership guard failed");
      current.status = "complete";
      await closeBrowser();
      await fs.writeFile(path.join(output, `run-${scenario.id}.json`), `${JSON.stringify(current, null, 2)}\n`, { flag: "wx" });
      report.runs.push(current);
      report.activeRun = undefined;
      current = undefined;
      if (report.runs.filter(run => run.size === scenario.size).length === 4) {
        const runs = report.runs.filter(run => run.size === scenario.size);
        const timing = timingGate(runs, protocol.interpretation);
        report.cells[scenario.size] = { timing, attribution: attributionGate(runs, protocol.interpretation) };
        if (!timing.pass) {
          report.status = "inconclusive";
          report.stopReason = { kind: "calibration", message: `${scenario.size}-row timing stability/difference gate failed` };
          await save();
          break;
        }
      }
      await save();
    }
    if (!report.stopReason) report.status = report.cells[5000]?.attribution.combinedConsistent ? "tentative-broad-category" : "inconclusive";
  } catch (error) {
    report.status = "inconclusive";
    report.stopReason ||= { kind: "fault", message: sanitize(error) };
    if (current) current.faults.push(sanitize(error));
  } finally {
    if (trace) {
      try {
        const remaining = Math.min(protocol.caps.traceStopSeconds * 1000, deadline - performance.now());
        if (remaining > 0) await bounded(trace.stop(), remaining, "partial trace stop");
      } catch (error) { if (current) current.faults.push(sanitize(error)); }
      try { if (current) current.capture = trace.finish(); } catch (error) { report.cleanup.traceError = sanitize(error); }
    }
    try { await closeBrowser(); report.cleanup.browserClosed = true; } catch (error) { report.cleanup.browserError = sanitize(error); }
    if (host) {
      host.server.closeAllConnections();
      await new Promise(resolve => host.server.close(resolve));
      report.serverRequests = host.requests;
      report.serverErrors = host.errors;
      report.cleanup.serverClosed = true;
    }
    clearTimeout(watchdog);
    if (report.cleanup.traceError || report.cleanup.browserError) {
      report.status = "inconclusive";
      report.stopReason ||= { kind: "cleanup", message: "Owned-resource cleanup could not be verified" };
    }
    report.sequenceComplete = report.runs.length === protocol.runOrder.length;
    await save();
  }
  console.log(JSON.stringify({ status: report.status, completedRuns: report.runs.length, stopReason: report.stopReason, traceBytes: report.traceBytes }, null, 2));
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
