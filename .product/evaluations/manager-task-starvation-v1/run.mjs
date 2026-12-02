import fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright-core';
import { makeLibrary } from '../sidebar-rendering-v1/fixtures.mjs';
import { verifyGuards } from '../manager-render-diagnosis-v1/observer.mjs';
import { readPackage, hash } from '../manager-render-diagnosis-v1/setup.mjs';
import { installProbe, summarize, operationGaps, idleGate, decision } from './observer.mjs';
const [sourceArgument, revision, outputArgument] = process.argv.slice(2);
if (!outputArgument) throw Error('EXACT_DIST EXACT_REVISION NEW_OUTPUT_DIRECTORY required');
const here = path.dirname(new URL(import.meta.url).pathname),
  dist = path.resolve(sourceArgument),
  output = path.resolve(outputArgument);
const protocol = JSON.parse(await fs.readFile(path.join(here, 'protocol.json'), 'utf8'));
if (revision !== protocol.sourceRevision) throw Error('Exact preregistered source required');
if (hash(await fs.readFile(path.resolve(here, protocol.fixture))) !== protocol.fixtureSha256) throw Error('Frozen fixture changed');
const packaged = await readPackage(dist, protocol.packageHashes);
await fs.mkdir(output);
const started = performance.now(),
  deadline = started + protocol.caps.totalMs;
const report = {
  kind: protocol.kind,
  observerVersion: 3,
  revision,
  packageManifest: packaged.manifest,
  packageManifestSha: packaged.manifestSha256,
  provenance: {},
  runs: [],
  status: 'incomplete',
  productImprovement: false,
  optionalCounters: 'omitted to minimize observer work',
  controls: {
    headless: true,
    osInput: false,
    osFocus: false,
    clipboardBackend: false,
    actualMV3: true,
    freshProfiles: true
  }
};
for (const file of ['protocol.json', 'observer.mjs', 'run.mjs']) report.provenance[file] = hash(await fs.readFile(path.join(here, file)));
for (const file of ['../sidebar-rendering-v1/fixtures.mjs', '../manager-render-diagnosis-v1/observer.mjs', '../manager-render-diagnosis-v1/setup.mjs']) report.provenance[file] = hash(await fs.readFile(path.resolve(here, file)));
let context, launchPromise, temporary, current, lastSaved;
const launchArgs = [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`];
report.launch = {
  headless: true,
  permissions: [],
  viewport: protocol.viewport,
  colorScheme: 'light',
  args: launchArgs.map(sanitizeArg => sanitizeArg.replaceAll(dist, '${SOURCE}')),
  nominalIntervalMs: protocol.intervalMs
};
const sanitize = value => String(value).replaceAll(dist, '${SOURCE}').replaceAll(chromium.executablePath(), '${CHROMIUM}').replaceAll(here, '${SUITE}');
const save = async () => {
  report.elapsedMs = performance.now() - started;
  const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > protocol.caps.rawBytes - 4096) throw Error('Registered raw receipt cap reached; prior partial receipt retained');
  await fs.writeFile(path.join(output, 'results.json'), bytes);
  lastSaved = bytes;
};
async function bounded(promise, ms, label) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error(label + ' bound reached')), Math.max(1, Math.min(ms, deadline - performance.now())));
    })]);
  } finally {
    clearTimeout(timer);
  }
}
async function close() {
  if (launchPromise) {
    try {
      context ??= await launchPromise;
    } catch {}
    launchPromise = undefined;
  }
  if (context) {
    let cleanupTimer;
    try {
      await Promise.race([context.close(), new Promise((_, reject) => {
        cleanupTimer = setTimeout(() => reject(Error('Owned browser cleanup exceeded5s')), 5000);
      })]);
    } finally {
      clearTimeout(cleanupTimer);
    }
    context = undefined;
    if (current) current.browserClosed = true;
  }
  if (temporary) {
    await fs.rm(temporary, {
      recursive: true,
      force: true
    });
    temporary = undefined;
    if (current) current.profileRemoved = true;
  }
}
const watchdog = setTimeout(() => {
  report.stopReason ??= 'Registered90s total cap reached';
  void context?.close();
}, protocol.caps.totalMs);
try {
  for (let index = 0; index < protocol.runOrder.length; index++) {
    if (performance.now() >= deadline) throw Error('Registered total cap reached');
    const size = protocol.runOrder[index],
      library = makeLibrary(size, protocol.minimumCharacters),
      expected = [...library].sort((a, b) => a.title.localeCompare(b.title));
    current = {
      id: `${index + 1}-${size}`,
      size,
      fixtureSha: hash(JSON.stringify(library)),
      expectedCommandsSha: hash(JSON.stringify(expected.map(p => p.command))),
      errors: [],
      networkBlocked: [],
      valid: false
    };
    report.runs.push(current);
    await save();
    temporary = await fs.mkdtemp(path.join(tmpdir(), 'pd-task-gap-'));
    launchPromise = chromium.launchPersistentContext(path.join(temporary, 'profile'), {
      headless: true,
      timeout: Math.max(1, Math.min(protocol.caps.launchMs, deadline - performance.now())),
      executablePath: chromium.executablePath(),
      permissions: [],
      viewport: protocol.viewport,
      colorScheme: 'light',
      args: launchArgs
    });
    context = await bounded(launchPromise, protocol.caps.launchMs, 'Browser launch');
    launchPromise = undefined;
    report.browser = context.browser()?.version();
    await context.addInitScript(() => {
      const calls = [],
        clipboard = Object.freeze(Object.fromEntries(['read', 'readText', 'write', 'writeText'].map(method => [method, async () => {
          calls.push(method);
          throw Error('Owned diagnostic denies clipboard');
        }])));
      Object.defineProperty(navigator, 'clipboard', {
        configurable: false,
        value: clipboard
      });
      const original = document.execCommand.bind(document),
        exec = (command, ...args) => {
          if (['copy', 'cut', 'paste'].includes(String(command).trim().toLowerCase())) {
            calls.push('execCommand:' + command);
            return false;
          }
          return original(command, ...args);
        };
      document.execCommand = exec;
      window.__pd062Guard = {
        calls,
        preflight: null,
        intact: () => navigator.clipboard === clipboard && document.execCommand === exec
      };
    });
    await context.route(/^https?:/, route => {
      current.networkBlocked.push(route.request().url().replace(/\?.*$/, ''));
      return route.abort();
    });
    const worker = context.serviceWorkers()[0] ?? (await bounded(context.waitForEvent('serviceworker'), 10000, 'Background readiness'));
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => current.errors.push(sanitize(e.stack ?? e)));
    const cdp = await context.newCDPSession(page);
    try {
      const commandLine = await cdp.send('Browser.getBrowserCommandLine');
      current.actualLaunchArguments = commandLine.arguments.map(arg => sanitize(arg).replaceAll(temporary, '${PROFILE}'));
      current.commandLineProvenance = { available: true };
    } catch (error) {
      const knownRestriction = 'Command line not returned because --enable-automation not set.';
      if (!String(error).includes(knownRestriction)) throw error;
      current.commandLineProvenance = {
        available: false,
        reason: knownRestriction,
        configuredArgumentsRetained: true,
        inferredActualArguments: false
      };
    } finally {
      await cdp.detach();
    }
    await page.goto('chrome-extension://' + new URL(worker.url()).host + '/src/options/index.html');
    await page.getByLabel('Prompt title', {
      exact: true
    }).waitFor();
    current.clipboardPreflight = await verifyGuards(page);
    current.pastePreflight = await page.evaluate(() => {
      const result = document.execCommand('paste'),
        calls = [...__pd062Guard.calls];
      __pd062Guard.calls.length = 0;
      return {
        result,
        calls,
        intact: __pd062Guard.intact()
      };
    });
    if (current.pastePreflight.result !== false || current.pastePreflight.calls.length !== 1 || !current.pastePreflight.intact) throw Error('Paste denial preflight failed');
    const send = message => page.evaluate(async message => {
      const result = await chrome.runtime.sendMessage(message);
      if (!result?.ok) throw Error(result?.error);
      return result.data;
    }, message);
    await bounded(send({
      type: 'PROMPTS_REPLACE_ALL',
      prompts: library
    }), 15000, 'Owned seed');
    const settings = await send({
      type: 'SETTINGS_GET'
    });
    await send({
      type: 'SETTINGS_SAVE',
      settings: {
        ...settings,
        theme: 'light',
        trigger: ';;',
        favoritePromptIdsByHost: {},
        disabledHosts: []
      }
    });
    await page.reload();
    await page.getByLabel('Prompt title', {
      exact: true
    }).waitFor();
    current.reloadedClipboardPreflight = await verifyGuards(page);
    const selected = () => page.evaluate(() => ({
      title: document.querySelector('[aria-label="Prompt title"]')?.value,
      command: document.querySelector('[aria-label="Command"]')?.value,
      body: document.querySelector('[aria-label="Prompt content"]')?.value
    }));
    const automatic = await selected();
    current.automaticInitialSelection = {
      title: automatic.title,
      command: automatic.command,
      bodySha: hash(automatic.body ?? ''),
      matchingFixtureId: library.find(prompt => prompt.command === '/' + automatic.command)?.id ?? null
    };
    current.libraryBeforeSelectionSha = hash(JSON.stringify(await send({ type: 'PROMPTS_LIST' })));
    const chosenRow = page.locator('.pd-sidebar-prompts button').filter({
      has: page.getByText(expected[0].command, { exact: true })
    });
    await chosenRow.click();
    await page.waitForFunction(chosen =>
      document.querySelector('[aria-label="Prompt title"]')?.value === chosen.title &&
      document.querySelector('[aria-label="Command"]')?.value === chosen.command.slice(1) &&
      document.querySelector('[aria-label="Prompt content"]')?.value === chosen.body,
      { title: expected[0].title, command: expected[0].command, body: expected[0].body }
    );
    const deliberate = await selected();
    current.deliberateSelection = {
      id: expected[0].id,
      title: deliberate.title,
      command: deliberate.command,
      bodySha: hash(deliberate.body ?? '')
    };
    current.libraryAfterSelectionSha = hash(JSON.stringify(await send({ type: 'PROMPTS_LIST' })));
    current.selectionLeavesLibraryExact = current.libraryBeforeSelectionSha === current.libraryAfterSelectionSha;
    if (!current.selectionLeavesLibraryExact) throw Error('Setup selection changed the saved library');
    await save();
    const search = page.getByLabel('Search prompts', {
      exact: true
    });
    await search.fill(protocol.missingQuery);
    await page.waitForFunction(() => document.querySelector('.pd-sidebar-prompts > .space-y-1')?.firstElementChild?.tagName !== 'BUTTON');
    const beforeSelected = await selected();
    current.selectedBefore = {
      title: beforeSelected.title,
      command: beforeSelected.command,
      bodySha: hash(beforeSelected.body ?? '')
    };
    if (beforeSelected.title !== expected[0].title || beforeSelected.command !== expected[0].command.slice(1) || beforeSelected.body !== expected[0].body) throw Error('Selected saved fixture mismatch before measurement');
    await installProbe(page, {
      ...protocol,
      size
    });
    const pre = await page.evaluate(() => __taskGap.collectIdle('pre'));
    current.preIdle = {
      ...pre,
      ...summarize(pre.timestamps)
    };
    current.preIdleValid = idleGate(current.preIdle, protocol.idle);
    await save();
    if (!current.preIdleValid) {
      report.stopReason = 'Pre-idle calibration gate failed; no additional measured operations';
      break;
    }
    await page.evaluate(() => __taskGap.prepare());
    const outerStart = performance.now();
    const measurement = await bounded((async () => {
      await search.fill(protocol.broadQuery);
      return page.evaluate(() => __taskGap.done);
    })(), protocol.caps.operationMs, 'Trusted broad reveal');
    current.automationElapsedMs = performance.now() - outerStart;
    current.marks = measurement;
    await save();
    const post = await page.evaluate(() => __taskGap.collectIdle('post'));
    current.postIdle = {
      ...post,
      ...summarize(post.timestamps)
    };
    const observed = await page.evaluate(() => {
      clearInterval(__taskGap.interval);
      const owner = document.querySelector('.pd-sidebar-prompts > .space-y-1');
      return {
        ticks: __taskGap.ticks,
        visibility: document.visibilityState,
        visibilityChanges: __taskGap.visibilityChanges,
        query: document.querySelector('[aria-label="Search prompts"]').value,
        commands: [...owner.children].map(n => n.innerText.split('\n').at(-1)),
        rowCount: owner.childElementCount,
        guard: {
          intact: __pd062Guard.intact(),
          calls: [...__pd062Guard.calls]
        },
        error: __taskGap.error
      };
    });
    const intervals = operationGaps(observed.ticks, measurement.input.at, measurement.rowsReady);
    current.operation = {
      ...measurement,
      inputToRowsReadyMs: measurement.rowsReady - measurement.input.at,
      rowsToTwoRafMs: measurement.twoRaf - measurement.rowsReady,
      intervals,
      maxGapMs: intervals.length ? Math.max(...intervals.map(x => x.ms)) : null
    };
    current.ticks = observed.ticks;
    current.visibility = observed.visibility;
    current.visibilityChanges = observed.visibilityChanges;
    current.observedCommands = observed.commands;
    current.actualCommandsSha = hash(JSON.stringify(observed.commands));
    current.rowCount = observed.rowCount;
    current.query = observed.query;
    current.guard = observed.guard;
    current.postIdleValid = idleGate(current.postIdle, protocol.idle);
    const afterSelected = await selected();
    current.selectedAfter = {
      title: afterSelected.title,
      command: afterSelected.command,
      bodySha: hash(afterSelected.body ?? '')
    };
    const saved = await send({
      type: 'PROMPTS_LIST'
    });
    const savedSelected = saved.find(p => p.id === expected[0].id);
    current.savedSelected = savedSelected ? {
      id: savedSelected.id,
      title: savedSelected.title,
      command: savedSelected.command,
      bodySha: hash(savedSelected.body ?? ''),
      defaultContentSha: hash(savedSelected.versions.find(v => v.id === savedSelected.defaultVersionId)?.content ?? '')
    } : null;
    current.checks = {
      exactRows: observed.commands.length === size &&
        observed.commands.every((v, i) => v === expected[i].command),
      exactQuery: observed.query === protocol.broadQuery,
      trustedInput: measurement.input.trusted &&
        measurement.input.value === protocol.broadQuery &&
        measurement.input.start === protocol.broadQuery.length &&
        measurement.input.end === protocol.broadQuery.length,
      selectedRetained: JSON.stringify(current.selectedBefore) === JSON.stringify(current.selectedAfter) &&
        current.savedSelected?.id === expected[0].id &&
        current.savedSelected.title === expected[0].title &&
        current.savedSelected.command === expected[0].command &&
        current.savedSelected.bodySha === hash(expected[0].body) &&
        current.savedSelected.defaultContentSha === hash(expected[0].body),
      hasFollowingTick: observed.ticks.some(t => t > measurement.rowsReady),
      operationSample: intervals.length > 0,
      foreground: observed.visibility === 'visible' &&
        observed.visibilityChanges.every(x => x.state === 'visible'),
      preIdle: current.preIdleValid,
      postIdle: current.postIdleValid,
      guardIntact: observed.guard.intact && observed.guard.calls.length === 0,
      noBackgroundErrors: current.errors.length === 0 &&
        current.networkBlocked.length === 0 &&
        !observed.error
    };
    current.valid = Object.values(current.checks).every(Boolean);
    await close();
    await save();
    if (!current.valid) {
      report.stopReason = 'Invalid post-operation comparison; no additional measured operations';
      break;
    }
  }
  report.decision = decision(report.runs, protocol.decision);
  report.status = report.decision.conclusive ? 'observed' : 'inconclusive';
} catch (error) {
  report.status = 'fault';
  report.observerFailure = sanitize(error.stack ?? error);
} finally {
  clearTimeout(watchdog);
  try {
    await close();
    report.cleanup = {
      browserClosed: true,
      ownedProfilesRemoved: true
    };
  } catch (error) {
    report.cleanup = {
      fault: sanitize(error)
    };
  }
  try {
    await save();
  } catch (error) {
    if (lastSaved) {
      const partial = JSON.parse(lastSaved);
      partial.status = 'fault';
      partial.stopReason = sanitize(error);
      partial.cleanup = report.cleanup;
      partial.elapsedMs = performance.now() - started;
      const retained = JSON.stringify(partial, null, 2) + '\n';
      if (Buffer.byteLength(retained) <= protocol.caps.rawBytes) {
        await fs.writeFile(path.join(output, 'results.json'), retained);
      }
    }
    console.error(sanitize(error));
  }
}
console.log(JSON.stringify({
  status: report.status,
  stopReason: report.stopReason,
  decision: report.decision,
  observerFailure: report.observerFailure,
  runs: report.runs.map(r => ({
    id: r.id,
    valid: r.valid,
    maxGapMs: r.operation?.maxGapMs,
    preIdleValid: r.preIdleValid,
    postIdleValid: r.postIdleValid
  })),
  cleanup: report.cleanup
}, null, 2));
