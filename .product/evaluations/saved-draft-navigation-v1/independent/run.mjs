import { pendingCancelPass } from './pending-state.mjs';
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
  kind: 'synthetic-independent-mv3-draft-navigation-and-held-save',
  revision,
  optionsSha256: optionsSha,
  executableSha256: executableSha,
  scenarioSha256: sha(specBytes),
  runnerSha256: sha(await fs.readFile(new URL(import.meta.url))),
  baseDiscoveryRunnerSha256: '555c5566bb61fe0b6443a4ef2c82d0afcdec322e917fe9c1fe4425c4d4a9dabc',
  fixtureMethodRevision: 'O83-independent-required-version-metadata-v1',
  observerRevision: 'O83-independent-pending-status-v2',
  pendingStatusHelperSha256: sha(await fs.readFile(new URL('./pending-state.mjs', import.meta.url))),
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
  const escaped = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nested = page.locator('div.mt-1', {
    hasText: new RegExp(`^${escaped}$`)
  });
  const row = page.locator('.pd-sidebar-prompts button').filter({
    has: nested
  });
  if ((await row.count()) !== 1 || !(await row.isVisible())) throw new Error(`Exact visible command row unavailable: ${command}`);
  await row.click();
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
    current.fixtureVerified = seeded.saved.length === 3 && a?.title === spec.fixture.a.title && b?.title === spec.fixture.b.title && a.body === spec.fixture.a.content && b.body === spec.fixture.b.content && equal(a.aliases, spec.fixture.a.aliases) && equal(b.aliases, spec.fixture.b.aliases) && equal(seeded.ui.selectedCommands, [spec.fixture.a.command]) && seeded.ui.fields.Command?.value === bareCommand && seeded.ui.fields['Prompt title']?.value === spec.fixture.a.title && seeded.ui.fields['Prompt content']?.value === spec.fixture.a.content;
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
    const rowFor = command => page.locator('.pd-sidebar-prompts button').filter({
      has: page.getByText(command, {
        exact: true
      })
    });
    const activate = async (command, key) => {
      const row = rowFor(command);
      if ((await row.count()) !== 1) throw Error('Nonunique exact command row');
      await row.focus();
      await row.press(key);
      await settle();
    };
    const storeExact = (left, right) => equal(left.saved, right.saved);
    const mutations = state => state.ui.receipts.filter(r => !['PROMPTS_LIST', 'SETTINGS_GET'].includes(r.message.type));
    if (kind === 'keyboard-description-variant') {
      await page.getByLabel('Description', {
        exact: true
      }).fill(change.description);
      await page.getByRole('button', {
        name: 'Add variant',
        exact: true
      }).click();
      await page.getByLabel('Variant name', {
        exact: true
      }).fill(change.variant.name);
      await page.getByLabel('Variant suffix', {
        exact: true
      }).fill(change.variant.suffix);
      await page.getByLabel(`Variant content for ${change.variant.name} (${change.variant.suffix})`, {
        exact: true
      }).fill(change.variant.content);
      await settle();
      const edited = await snapshot('independent-description-variant-draft');
      current.states.push(edited);
      if (edited.ui.extra.description !== change.description || !equal(edited.ui.extra.variants, [change.variant]) || !edited.ui.unsavedChangesVisible) throw Error('Independent local draft precondition failed');
      await selectCommand(spec.fixture.a.command);
      await settle();
      const same = await snapshot('same-active-row');
      current.states.push(same);
      const sameQuestions = current.dialogs.length;
      await activate(spec.fixture.b.command, 'Enter');
      const cancel = await snapshot('keyboard-B-cancel');
      current.states.push(cancel);
      const cancelQuestions = current.dialogs.length;
      current.nextDialogPolicy = 'accept';
      await activate(spec.fixture.c.command, 'Space');
      const third = await snapshot('keyboard-C-discard');
      current.states.push(third);
      await selectCommand(spec.fixture.a.command);
      await settle();
      const returned = await snapshot('return-A-saved');
      current.states.push(returned);
      current.checks = {
        sameActiveNoQuestion: sameQuestions === 0 && equal(same.ui.extra.variants, edited.ui.extra.variants) && same.ui.extra.description === change.description,
        cancelExactlyOnce: cancelQuestions === 1 && current.dialogs[0]?.policy === 'dismiss',
        cancelKeepsDescriptionVariant: cancel.ui.extra.description === change.description && equal(cancel.ui.extra.variants, [change.variant]) && equal(cancel.ui.selectedCommands, [spec.fixture.a.command]) && cancel.ui.unsavedChangesVisible,
        keyboardFocusStaysOnB: cancel.ui.extra.focusedCommand === spec.fixture.b.command,
        exactThirdAfterAffirmative: current.dialogs.length === 2 && current.dialogs[1]?.policy === 'accept' && equal(third.ui.selectedCommands, [spec.fixture.c.command]),
        reopenUsesSavedA: equal(returned.ui.selectedCommands, [spec.fixture.a.command]) && returned.ui.extra.description === '' && returned.ui.extra.variants.length === 0 && !returned.ui.unsavedChangesVisible,
        queryRetained: current.states.every(s => s.ui.extra.query === seeded.ui.extra.query),
        durableExactNoWrites: storeExact(seeded, returned) && mutations(returned).length === 0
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
      const backend = await snapshot('backend-save-complete-manager-ack-held');
      current.states.push(backend);
      const stored = backend.saved.find(p => p.id === spec.fixture.a.id);
      if (stored.description !== change.submittedDescription || stored.versions.length !== 2 || stored.versions.at(-1).changelog !== change.submittedNote) throw Error('Actual earlier backend Save not verified before later input');
      await page.getByLabel('Description', {
        exact: true
      }).fill(change.laterDescription);
      await page.getByLabel('Tags', {
        exact: true
      }).fill(change.laterTags);
      await settle();
      const later = await snapshot('later-local-input-before-ack');
      current.states.push(later);
      if (later.ui.extra.description !== change.laterDescription || later.ui.extra.tags !== change.laterTags || later.ui.extra.saveGate.released) throw Error('Later held local input precondition failed');
      await activate(spec.fixture.b.command, 'Enter');
      const cancel = await snapshot('pending-save-keyboard-cancel');
      current.states.push(cancel);
      await page.evaluate(() => saveGate.release());
      await page.waitForFunction(() => saveGate.released && navigationReceipts.some(r => r.message.type === 'PROMPTS_LIST' && r.reply?.ok && r.startedAt >= saveGate.releasedAt) && [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Save' && !b.disabled));
      await settle();
      const acknowledged = await snapshot('real-save-ack-load-adopted-with-later-draft');
      current.states.push(acknowledged);
      current.checks = {
        singleRealEarlierSave: mutations(acknowledged).length === 1 && mutations(acknowledged)[0].message.type === 'PROMPTS_SAVE' && mutations(acknowledged)[0].reply?.ok === true,
        backendBeforeLaterTyping: backend.ui.extra.saveGate.held && !backend.ui.extra.saveGate.released,
        oneCancelQuestion: current.dialogs.length === 1 && current.dialogs[0].policy === 'dismiss',
        cancelKeepsLaterInput: pendingCancelPass(cancel, spec.fixture.a.command, change),
        acknowledgedKeepsLaterDirtyInput: equal(acknowledged.ui.selectedCommands, [spec.fixture.a.command]) && acknowledged.ui.extra.description === change.laterDescription && acknowledged.ui.extra.tags === change.laterTags && acknowledged.ui.unsavedChangesVisible,
        exactEarlierDurableVersion: storeExact(backend, acknowledged),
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
