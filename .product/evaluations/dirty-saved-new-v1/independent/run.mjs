import { selectCommand as selectOwnedCommand } from '../../dirty-saved-new-discovery-v1/helpers.mjs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pendingCancelPass } from '../../saved-draft-navigation-v1/independent/pending-state.mjs';
import { navigationFixtures } from '../../manager-fixture-preflight-v1/fixtures.mjs';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
const [source, revision, expectedOptionsSha, expectedExecutableSha, output] = process.argv.slice(2);
const digestPattern = /^[a-f0-9]{64}$/;
if (!output || !digestPattern.test(expectedOptionsSha) || !digestPattern.test(expectedExecutableSha)) {
  throw new Error('SOURCE REVISION OPTIONS_SHA EXECUTABLE_SHA NEW_JSON required');
}
const MAX_WALL_MS = 90_000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const repository = fileURLToPath(new URL('../../../../', import.meta.url));
if (execFileSync('git', ['cat-file', '-t', revision], {
  cwd: repository,
  timeout: 5000
}).toString().trim() !== 'commit') throw Error('Release revision is not a real Git commit');
const mainSource = await fs.readFile(path.resolve(source, 'src/options/main.tsx'));
if (!mainSource.equals(execFileSync('git', ['show', `${revision}:src/options/main.tsx`], {
  cwd: repository,
  timeout: 5000,
  maxBuffer: 1024 * 1024
}))) throw Error('Released source differs from exact Git revision');
const dist = path.resolve(source, 'dist');
const html = await fs.readFile(path.join(dist, 'src/options/index.html'), 'utf8');
const asset = html.match(/src="([^"]+\.js)"/)[1];
const optionsSha = sha(await fs.readFile(path.join(dist, asset.replace(/^\//, ''))));
if (optionsSha !== expectedOptionsSha) throw new Error('Released options hash mismatch before launch');
const executableDigest = createHash('sha256');
for await (const chunk of createReadStream(chromium.executablePath())) executableDigest.update(chunk);
const executableSha = executableDigest.digest('hex');
if (executableSha !== expectedExecutableSha) throw new Error('Released executable hash mismatch before launch');
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();
const specBytes = await fs.readFile(new URL('./scenarios.json', import.meta.url));
const spec = JSON.parse(specBytes);
const fixtures = navigationFixtures(spec);
const report = {
  kind: 'synthetic-independent-mv3-rail-New-and-held-save',
  revision,
  optionsSha256: optionsSha,
  executableSha256: executableSha,
  scenarioSha256: sha(specBytes),
  runnerSha256: sha(await fs.readFile(new URL(import.meta.url))),
  baseDiscoveryRunnerSha256: '555c5566bb61fe0b6443a4ef2c82d0afcdec322e917fe9c1fe4425c4d4a9dabc',
  actualGitObjectVerified: true,
  mainSourceSha256: sha(mainSource),
  sharedNewHelperSha256: sha(await fs.readFile(new URL('../../dirty-saved-new-discovery-v1/helpers.mjs', import.meta.url))),
  fixtureMethodRevision: 'O86-shared-required-version-metadata-v1',
  observerRevision: 'O86-independent-v1',
  pendingStatusHelperSha256: sha(await fs.readFile(new URL('../../saved-draft-navigation-v1/independent/pending-state.mjs', import.meta.url))),
  fixtureGeneratorSha256: sha(await fs.readFile(new URL('../../manager-fixture-preflight-v1/fixtures.mjs', import.meta.url))),
  fixtureSha256: sha(Buffer.from(JSON.stringify(fixtures))),
  caps: {
    wallMs: MAX_WALL_MS,
    outputBytes: MAX_OUTPUT_BYTES
  },
  cases: []
};
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-saved-navigation-'));
let context;
let page;
let current;
let deadlineHit = false;
const watchdog = setTimeout(() => {
  deadlineHit = true;
  void context?.close().catch(() => {});
}, MAX_WALL_MS);
async function save() {
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  if (bytes.length > MAX_OUTPUT_BYTES) throw new Error(`Raw output cap exceeded: ${bytes.length}/${MAX_OUTPUT_BYTES}`);
  await fs.writeFile(output, bytes);
}
async function closeOwnedContext() {
  if (!context) return;
  const owned = context;
  let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Owned context close exceeded five seconds')), 5000);
    })]);
    if (owned.pages().length !== 0) throw new Error('Owned pages remain after context close');
    context = undefined;
  } finally {
    clearTimeout(timer);
  }
}
async function send(message) {
  return page.evaluate(async request => {
    const reply = await chrome.runtime.sendMessage(request);
    if (!reply.ok) throw new Error(reply.error);
    return reply.data;
  }, message);
}
async function settle() {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}
async function snapshot(label) {
  return {
    label,
    ui: await page.evaluate(() => {
      const fields = Object.fromEntries(['Prompt title', 'Command', 'Aliases', 'Prompt content', 'Changelog'].map(name => {
        const element = document.querySelector(`[aria-label="${name}"]`);
        return [name, element ? {
          value: element.value,
          selection: [element.selectionStart, element.selectionEnd, element.selectionDirection]
        } : null];
      }));
      return {
        fields,
        extra: {
          stagePresent: Boolean(document.querySelector('[data-pd-editor-new]')),
          stageVisible: [...document.querySelectorAll('[data-pd-editor-new]')].some(e => e.getClientRects().length > 0),
          rail: [...document.querySelectorAll('[aria-label="Saved prompt versions"] [role="listitem"]')].map(item => ({
            id: item.querySelector('strong')?.textContent,
            label: item.querySelector('input')?.value,
            default: [...item.querySelectorAll('span')].some(span => span.textContent.trim() === 'default')
          })),
          description: [...document.querySelectorAll('label')].find(n => n.firstElementChild?.textContent.trim() === 'Description')?.querySelector('input')?.value,
          tags: [...document.querySelectorAll('label')].find(n => n.firstElementChild?.textContent.trim() === 'Tags')?.querySelector('input')?.value,
          variants: [...document.querySelectorAll('[aria-label="Variant name"]')].map(input => {
            const card = input.parentElement.parentElement;
            return {
              name: input.value,
              suffix: card.querySelector('[aria-label="Variant suffix"]')?.value,
              content: card.querySelector('textarea')?.value
            };
          }),
          query: document.querySelector('[aria-label="Search prompts"]')?.value,
          focusedCommand: document.activeElement?.closest('.pd-sidebar-prompts button')?.querySelector('div.mt-1')?.textContent,
          saveGate: window.saveGate ? {
            enabled: window.saveGate.enabled,
            held: window.saveGate.held,
            released: window.saveGate.released,
            autoReleased: window.saveGate.autoReleased,
            reply: window.saveGate.reply,
            releasedAt: window.saveGate.releasedAt
          } : null
        },
        active: document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName,
        selectedCommands: [...document.querySelectorAll('.pd-sidebar-prompts button[aria-current="true"] div.mt-1')].map(element => element.textContent.trim()),
        unsavedChangesVisible: [...document.querySelectorAll('span')].some(element => element.textContent.trim() === 'Unsaved changes' && element.getClientRects().length > 0),
        status: document.body.innerText,
        receipts: structuredClone(window.navigationReceipts),
        gestures: structuredClone(window.navigationGestures),
        guard: {
          intact: window.navigationGuard.intact(),
          calls: [...window.navigationGuard.calls]
        }
      };
    }),
    saved: await send({
      type: 'PROMPTS_LIST'
    })
  };
}
async function selectCommand(command) {
  return selectOwnedCommand(page, command);
}
async function verifyGuard() {
  return page.evaluate(async () => {
    const guard = window.navigationGuard;
    if (!guard.intact() || guard.calls.length) throw new Error('Owned guard missing or unexpectedly used');
    let denials = 0;
    for (const method of ['read', 'readText', 'write', 'writeText']) {
      try {
        await navigator.clipboard[method]('OWNED PREFLIGHT');
      } catch {
        denials += 1;
      }
    }
    const execResults = ['copy', 'cut', 'paste'].map(command => document.execCommand(command));
    const receipt = {
      denials,
      execResults,
      calls: [...guard.calls],
      intact: guard.intact()
    };
    guard.calls.length = 0;
    if (denials !== 4 || execResults.some(Boolean) || !receipt.intact || receipt.calls.length !== 7) {
      throw new Error('Owned read/write/copy/cut/paste denial preflight failed');
    }
    return receipt;
  });
}
try {
  for (const kind of spec.cases) {
    if (deadlineHit) throw new Error('Overall discovery wall cap reached');
    current = {
      kind,
      states: [],
      dialogs: [],
      errors: [],
      blockedRequests: []
    };
    report.active = current;
    const profile = path.join(temporary, kind);
    context = await chromium.launchPersistentContext(profile, {
      headless: true,
      executablePath: chromium.executablePath(),
      timeout: 15_000,
      permissions: [],
      viewport: {
        width: 1280,
        height: 900
      },
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
    });
    current.browser = context.browser()?.version();
    const caseReceipt = current;
    context.on('close', () => {
      caseReceipt.contextCloseEventObserved = true;
    });
    await context.addInitScript(() => {
      const calls = [];
      const clipboard = Object.freeze(Object.fromEntries(['read', 'readText', 'write', 'writeText'].map(method => [method, async () => {
        calls.push(method);
        throw new Error('Owned clipboard denial');
      }])));
      Object.defineProperty(navigator, 'clipboard', {
        configurable: false,
        value: clipboard
      });
      const exec = command => {
        calls.push(`execCommand:${String(command)}`);
        return false;
      };
      document.execCommand = exec;
      window.navigationGuard = {
        calls,
        intact: () => navigator.clipboard === clipboard && document.execCommand === exec
      };
      window.navigationReceipts = [];
      window.navigationGestures = [];
      for (const type of ['click', 'input', 'change']) {
        document.addEventListener(type, event => window.navigationGestures.push({
          type,
          trusted: event.isTrusted,
          label: event.target.getAttribute?.('aria-label') || event.target.closest?.('button')?.textContent || event.target.tagName
        }), true);
      }
      window.saveGate = {
        enabled: false,
        held: false,
        released: false,
        autoReleased: false,
        reply: null,
        release: null
      };
      const native = chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage = (message, ...args) => {
        const entry = {
          message: structuredClone(message),
          startedAt: performance.now()
        };
        window.navigationReceipts.push(entry);
        const receive = (reply, deliver) => {
          entry.reply = structuredClone(reply);
          entry.receivedAt = performance.now();
          const finish = () => {
            entry.deliveredAt = performance.now();
            deliver(reply);
          };
          if (message.type === 'PROMPTS_SAVE' && reply?.ok && window.saveGate.enabled && !window.saveGate.held) {
            const gate = window.saveGate;
            gate.held = true;
            gate.reply = structuredClone(reply);
            let timer;
            gate.release = () => {
              if (gate.released) return;
              gate.released = true;
              gate.releasedAt = performance.now();
              clearTimeout(timer);
              finish();
            };
            timer = setTimeout(() => {
              gate.autoReleased = true;
              gate.release();
            }, 10000);
          } else finish();
        };
        if (typeof args.at(-1) === 'function') {
          const callback = args.pop();
          return native(message, ...args, reply => receive(reply, callback));
        }
        return new Promise((resolve, reject) => {
          native(message, ...args).then(reply => receive(reply, resolve), reject);
        });
      };
    });
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', {
      timeout: 10_000
    }));
    const origin = 'chrome-extension://' + new URL(worker.url()).host;
    await context.route('**/*', route => {
      if (route.request().url().startsWith(origin + '/')) return route.continue();
      current.blockedRequests.push(route.request().url());
      return route.abort();
    });
    page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => current.errors.push(String(error)));
    page.on('dialog', async dialog => {
      const policy = current.nextDialogPolicy ?? 'dismiss';
      current.nextDialogPolicy = 'dismiss';
      current.dialogs.push({
        type: dialog.type(),
        message: dialog.message(),
        policy
      });
      if (policy === 'accept') await dialog.accept();else await dialog.dismiss();
    });
    await page.goto(origin + '/src/options/index.html');
    await page.getByLabel('Prompt title', {
      exact: true
    }).waitFor();
    current.guardPreflight = await verifyGuard();
    await send({
      type: 'PROMPTS_REPLACE_ALL',
      prompts: fixtures
    });
    await page.reload();
    await page.getByLabel('Prompt title', {
      exact: true
    }).waitFor();
    current.guardAfterReload = await verifyGuard();
    await selectCommand(spec.fixture.a.command);
    const bareCommand = spec.fixture.a.command.slice(1);
    await page.waitForFunction(value => document.querySelector('[aria-label="Command"]')?.value === value, bareCommand);
    await settle();
    const seeded = await snapshot('persisted-preflight-before-edit');
    current.states.push(seeded);
    const a = seeded.saved.find(prompt => prompt.id === spec.fixture.a.id);
    const b = seeded.saved.find(prompt => prompt.id === spec.fixture.b.id);
    current.fixtureVerified = seeded.saved.length === 2 && a?.title === spec.fixture.a.title && b?.title === spec.fixture.b.title && a.body === spec.fixture.a.content && b.body === spec.fixture.b.content && equal(a.aliases, spec.fixture.a.aliases) && equal(b.aliases, spec.fixture.b.aliases) && equal(seeded.ui.selectedCommands, [spec.fixture.a.command]) && seeded.ui.fields.Command?.value === bareCommand && seeded.ui.fields['Prompt title']?.value === spec.fixture.a.title && seeded.ui.fields['Prompt content']?.value === spec.fixture.a.content;
    current.fixtureVerified = current.fixtureVerified && fixtures.every(expected => {
      const actual = seeded.saved.find(prompt => prompt.id === expected.id);
      return actual?.title === expected.title && actual.command === expected.command && actual.body === expected.body && equal(actual.aliases, expected.aliases) && equal(actual.versions, expected.versions);
    });
    if (!current.fixtureVerified) throw new Error('Persisted/editor fixture mismatch; actual state retained');
    await page.evaluate(() => {
      window.navigationReceipts = [];
      window.navigationGestures = [];
    });
    const change = spec.independent;
    const mutations = state => state.ui.receipts.filter(r => !['PROMPTS_LIST', 'SETTINGS_GET'].includes(r.message.type));
    const since = async start => page.evaluate(start => structuredClone(navigationReceipts.slice(start)), start);
    const mark = () => page.evaluate(() => navigationReceipts.length);
    const newButton = () => page.getByRole('button', {
      name: 'New prompt',
      exact: true
    });
    if (kind === 'rail-only-New-decisions') {
      await page.getByLabel('v1 label', {
        exact: true
      }).fill(change.railLabel);
      await settle();
      const edited = await snapshot('rail-only-local-edit');
      current.states.push(edited);
      if (edited.ui.extra.rail[0]?.label !== change.railLabel || !equal(edited.saved, seeded.saved)) throw Error('Rail-only precondition failed');
      const cancelStart = await mark();
      await newButton().click();
      await settle();
      current.cancelWindow = await since(cancelStart);
      const cancel = await snapshot('New-Cancel-rail-retained');
      current.states.push(cancel);
      const cancelQuestions = current.dialogs.length;
      current.nextDialogPolicy = 'accept';
      const affirmativeStart = await mark();
      await newButton().click();
      current.nextDialogPolicy = 'dismiss';
      await page.locator('[data-pd-editor-new]').waitFor({
        state: 'visible'
      });
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Prompt title' && document.activeElement.selectionStart === 0 && document.activeElement.selectionEnd === document.activeElement.value.length);
      await settle();
      current.affirmativeWindow = await since(affirmativeStart);
      const stage = await snapshot('authorized-New-stage-title-focus');
      current.states.push(stage);
      await selectCommand(spec.fixture.a.command);
      await settle();
      const returned = await snapshot('return-A-committed-rail');
      current.states.push(returned);
      current.checks = {
        cancelOneQuestion: cancelQuestions === 1 && current.dialogs[0]?.policy === 'dismiss',
        cancelExactRailAndOwner: equal(cancel.ui.selectedCommands, [spec.fixture.a.command]) && equal(cancel.ui.extra.rail, edited.ui.extra.rail) && equal(cancel.ui.fields, edited.ui.fields),
        cancelNoNewReadOrWrite: current.cancelWindow.length === 0,
        cancelFocusNew: cancel.ui.active === 'New prompt',
        cancelUnsavedIndicator: cancel.ui.unsavedChangesVisible,
        affirmativeOneQuestion: current.dialogs.length === 2 && current.dialogs[1]?.policy === 'accept',
        genuineFreshRead: current.affirmativeWindow.filter(r => r.message.type === 'PROMPTS_LIST').some(r => r.reply?.ok && equal(r.reply.data.map(p => p.id).sort(), fixtures.map(p => p.id).sort())),
        actualFocusedUntouchedStage: stage.ui.extra.stageVisible && stage.ui.active === 'Prompt title' && stage.ui.fields['Prompt title'].selection[0] === 0 && stage.ui.fields['Prompt title'].selection[1] === stage.ui.fields['Prompt title'].value.length,
        reopenedCommittedA: equal(returned.ui.selectedCommands, [spec.fixture.a.command]) && equal(returned.ui.extra.rail, seeded.ui.extra.rail) && !returned.ui.unsavedChangesVisible && Object.keys(seeded.ui.fields).every(key => returned.ui.fields[key].value === seeded.ui.fields[key].value),
        fullStoreExactZeroWrites: equal(seeded.saved, returned.saved) && mutations(returned).length === 0,
        queryRetained: returned.ui.extra.query === edited.ui.extra.query
      };
    } else {
      await page.getByLabel('Description', {
        exact: true
      }).fill(change.submittedDescription);
      await page.getByLabel('Changelog', {
        exact: true
      }).fill(change.submittedNote);
      await page.evaluate(() => {
        saveGate.enabled = true;
      });
      await page.getByRole('button', {
        name: 'Save',
        exact: true
      }).click();
      await page.waitForFunction(() => saveGate.held && saveGate.reply?.ok);
      const backend = await snapshot('backend-earlier-Save-complete-ack-held');
      current.states.push(backend);
      const earlier = backend.saved.find(p => p.id === spec.fixture.a.id);
      if (earlier.description !== change.submittedDescription || earlier.versions.length !== 2 || earlier.versions.at(-1).changelog !== change.submittedNote) throw Error('Earlier actual stored Save precondition failed');
      // Drain the real storage-triggered refresh before the no-New-read window, without substituting replies or using a fixed sleep.
      await page.waitForFunction(() => {
        const save = navigationReceipts.find(r => r.message.type === 'PROMPTS_SAVE' && r.reply?.ok);
        return save && navigationReceipts.some(r => r.message.type === 'SETTINGS_GET' && r.reply?.ok && r.startedAt > save.receivedAt) && navigationReceipts.some(r => r.message.type === 'PROMPTS_LIST' && r.reply?.ok && r.startedAt > save.receivedAt);
      });
      await settle();
      await page.getByLabel('Description', {
        exact: true
      }).fill(change.laterDescription);
      await page.getByLabel('Tags', {
        exact: true
      }).fill(change.laterTags);
      await settle();
      const later = await snapshot('later-local-fields-ack-still-held');
      current.states.push(later);
      if (later.ui.extra.description !== change.laterDescription || later.ui.extra.tags !== change.laterTags || later.ui.extra.saveGate.released) throw Error('Later pending local fields precondition failed');
      const start = await mark();
      await newButton().click();
      await settle();
      current.cancelWindow = await since(start);
      const cancel = await snapshot('pending-Save-New-Cancel');
      current.states.push(cancel);
      await page.evaluate(() => saveGate.release());
      await page.waitForFunction(() => saveGate.released && navigationReceipts.some(r => r.message.type === 'PROMPTS_LIST' && r.reply?.ok && r.startedAt >= saveGate.releasedAt) && [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Save' && !b.disabled));
      await settle();
      const acknowledged = await snapshot('acknowledged-earlier-Save-later-draft-retained');
      current.states.push(acknowledged);
      current.checks = {
        realEarlierSaveBeforeLaterInput: backend.ui.extra.saveGate.held && !backend.ui.extra.saveGate.released,
        oneCancelQuestion: current.dialogs.length === 1 && current.dialogs[0].policy === 'dismiss',
        exactLaterDraftWhileHeld: pendingCancelPass(cancel, spec.fixture.a.command, change),
        cancelNoNewReadOrWrite: current.cancelWindow.length === 0,
        cancelFocusNew: cancel.ui.active === 'New prompt',
        ackPreservesLaterDirtyDraft: equal(acknowledged.ui.selectedCommands, [spec.fixture.a.command]) && acknowledged.ui.extra.description === change.laterDescription && acknowledged.ui.extra.tags === change.laterTags && acknowledged.ui.unsavedChangesVisible,
        exactEarlierDurableHistory: equal(backend.saved, acknowledged.saved),
        singleSaveZeroExtraWrites: mutations(acknowledged).length === 1 && mutations(acknowledged)[0].message.type === 'PROMPTS_SAVE' && mutations(acknowledged)[0].reply?.ok,
        noAutoRelease: !acknowledged.ui.extra.saveGate.autoReleased
      };
    }
    const final = current.states.at(-1);
    current.checks.guardsAndNetwork = current.states.every(s => s.ui.guard.intact && s.ui.guard.calls.length === 0) && current.errors.length === 0 && current.blockedRequests.length === 0;
    current.checks.trustedObservedGestures = final.ui.gestures.length > 0 && final.ui.gestures.every(g => g.trusted);
    current.passed = Object.values(current.checks).every(Boolean);
    await closeOwnedContext();
    current.browserClosed = true;
    context = undefined;
    page = undefined;
    await fs.rm(profile, {
      recursive: true,
      force: true
    });
    current.profileRemoved = true;
    report.cases.push(current);
    report.active = undefined;
    current = undefined;
    await save();
  }
} catch (error) {
  report.observerFailure = String(error.stack || error);
  if (page && current) {
    try {
      current.states.push(await snapshot('actual-state-at-observer-fault'));
    } catch (snapshotError) {
      current.snapshotError = String(snapshotError);
    }
  }
} finally {
  try {
    if (context) await closeOwnedContext();
    report.ownedContextCloseCompleted = true;
  } catch (error) {
    report.closeFailure = String(error);
  }
  clearTimeout(watchdog);
  await fs.rm(temporary, {
    recursive: true,
    force: true
  });
  report.cleanup = {
    ownedContextCloseCompleted: report.ownedContextCloseCompleted === true,
    ownedProfilesRemoved: true,
    deadlineHit
  };
  try {
    await save();
  } catch (error) {
    report.outputFailure = String(error);
    console.error(JSON.stringify({
      outputFailure: report.outputFailure,
      cleanup: report.cleanup
    }));
  }
}
console.log(JSON.stringify({
  observerFailure: report.observerFailure,
  cases: report.cases.map(c => ({
    kind: c.kind,
    fixtureVerified: c.fixtureVerified,
    checks: c.checks,
    passed: c.passed
  })),
  cleanup: report.cleanup
}));
