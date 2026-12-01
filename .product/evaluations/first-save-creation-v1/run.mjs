import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [distArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST FULL_REVISION OUTPUT');
const dist = resolve(distArg), here = dirname(fileURLToPath(import.meta.url));
const runnerBytes = await readFile(fileURLToPath(import.meta.url));
const scenarioBytes = await readFile(resolve(here, 'scenarios.json'));
const scenarios = JSON.parse(scenarioBytes), results = [];
const token = value => '/' + value.replace(/^\//, '');
const hash = value => createHash('sha256').update(value).digest('hex');
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-first-save-v1-'));
const server = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end('<textarea aria-label="Synthetic host draft"></textarea><script>window.inputEvents=[];document.querySelector("textarea").addEventListener("input",e=>inputEvents.push({type:e.inputType,data:e.data}));</script>');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
let context;
try {
  context = await chromium.launchPersistentContext(resolve(temporary, 'profile'), {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  async function newManager() {
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    await page.addInitScript(() => {
      const native = chrome.runtime.sendMessage.bind(chrome.runtime);
      window.creationProbe = { native, mode: null, target: 'PROMPTS_SAVE', seen: 0, release: null, writes: [] };
      chrome.runtime.sendMessage = (message, ...args) => {
        const probe = window.creationProbe;
        if (message.type === 'PROMPTS_SAVE') probe.writes.push(JSON.parse(JSON.stringify(message)));
        if (!probe.mode || message.type !== probe.target) return native(message, ...args);
        const mode = probe.mode; probe.mode = null; probe.seen++;
        const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
        const deliver = response => {
          if (!callback) return response;
          if (mode === 'refresh-failure') { probe.mode = 'failure'; probe.target = 'PROMPTS_LIST'; callback(response); return; }
          if (mode !== 'uncertain') { callback(response); return; }
          const descriptor = Object.getOwnPropertyDescriptor(chrome.runtime, 'lastError');
          Object.defineProperty(chrome.runtime, 'lastError', { configurable: true, get: () => ({ message: 'The message port closed before a response was received.' }) });
          try { callback(response); } finally {
            if (descriptor) Object.defineProperty(chrome.runtime, 'lastError', descriptor);
            else delete chrome.runtime.lastError;
          }
        };
        if (mode === 'failure') {
          const reply = { ok: false, error: 'Synthetic first Save failed before commit. Try again.' };
          if (callback) { queueMicrotask(() => deliver(reply)); return; }
          return Promise.resolve(reply);
        }
        if (mode === 'hold') {
          if (callback) { probe.release = () => native(message, ...args); return; }
          return new Promise(resolve => { probe.release = () => resolve(native(message, ...args)); });
        }
        if (callback) return native(message, deliver);
        return native(message, ...args).then(() => { throw Error('Synthetic committed-but-unconfirmed Promise response'); });
      };
    });
    await page.goto(url); await page.getByLabel('Prompt title', { exact: true }).waitFor();
    return page;
  }
  const page = await newManager();
  const title = p => p.getByLabel('Prompt title', { exact: true });
  const body = p => p.getByLabel('Prompt content', { exact: true });
  const command = p => p.getByLabel('Command', { exact: true });
  const button = (p, name) => p.getByRole('button', { name, exact: true });
  const send = async message => {
    const reply = await page.evaluate(message => window.creationProbe.native(message), message);
    if (!reply.ok) throw Error(JSON.stringify(reply));
    return reply.data;
  };
  const list = () => send({ type: 'PROMPTS_LIST' });
  const seed = (await list())[0];
  const settings = await send({ type: 'SETTINGS_GET' });
  const timestamp = '2026-01-01T00:00:00.000Z';
  const baseline = { ...seed, id: 'first-save-baseline', title: 'Existing baseline', command: '/first-save-baseline', aliases: [], tags: [],
    variables: {}, variants: [], body: 'Existing saved body', defaultVersionId: 'v1',
    versions: [{ ...seed.versions[0], id: 'v1', promptId: 'first-save-baseline', content: 'Existing saved body', isDefault: true }], useCount: 0 };
  async function waitValue(locator, expected) {
    await locator.waitFor();
    await locator.evaluate((element, expected) => new Promise((done, reject) => {
      const until = performance.now() + 4500;
      const poll = () => element.value === expected ? done() : performance.now() > until ? reject(Error('Input did not adopt expected value')) : setTimeout(poll, 20);
      poll();
    }), expected);
  }
  async function select(p, prompt) {
    await button(p, `${prompt.title} ${prompt.command}`).click(); await waitValue(title(p), prompt.title);
  }
  async function reset() {
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [baseline] });
    await page.reload(); await title(page).waitFor(); await pause(250);
    await page.evaluate(() => { window.creationProbe.writes = []; });
  }
  async function newDraft(p = page) {
    const previous = await command(p).inputValue();
    await button(p, 'New prompt').click();
    await p.waitForFunction(previous => document.querySelector('[aria-label="Command"]')?.value !== previous, previous);
    await pause(180);
    return { command: token(await command(p).inputValue()), title: await title(p).inputValue() };
  }
  async function recordByCommand(value) { return (await list()).find(prompt => prompt.command === value); }
  const contentOf = prompt => prompt?.versions.find(version => version.id === prompt.defaultVersionId)?.content;
  const feedback = p => p.locator('main header > div:last-child > span').first().innerText();
  const writes = p => p.evaluate(() => window.creationProbe.writes);
  const observe = async p => ({ title: await title(p).inputValue(), body: await body(p).inputValue(), command: token(await command(p).inputValue()),
    variables: await p.locator('input[aria-label^="Default value for"]').evaluateAll(inputs => inputs.map(input => [input.getAttribute('aria-label'), input.value])),
    variants: await p.getByLabel('Variant name', { exact: true }).evaluateAll(inputs => inputs.map(input => input.value)),
    note: await p.getByLabel('Changelog', { exact: true }).inputValue(), minor: await p.getByLabel('Minor edit without version', { exact: true }).count() ? await p.getByLabel('Minor edit without version', { exact: true }).isChecked() : null });
  async function save(p = page) {
    await button(p, 'Save').click();
    await p.getByText('Saved locally', { exact: true }).first().waitFor();
    await pause(250);
  }
  async function metadata(p, prefix) {
    await title(p).fill(`${prefix} title Ω`); await body(p).fill(`${prefix} {{subject}}\nline two \t\n`);
    await p.getByLabel('Input type for subject', { exact: true }).selectOption('textarea');
    await p.getByLabel('Default value for subject', { exact: true }).fill(`${prefix} default Ω`);
    if (!await p.getByLabel('Variant name', { exact: true }).count()) await button(p, 'Add variant').click();
    await p.getByLabel('Variant name', { exact: true }).fill(`${prefix} variant`);
    await p.getByLabel('Variant suffix', { exact: true }).fill(prefix.toLowerCase());
    await p.locator('textarea[aria-label^="Variant content for"]').fill(`${prefix} variant content Ω\n`);
    await p.getByLabel('Changelog', { exact: true }).fill(`${prefix} note`);
  }
  async function palette(draft, expected, shouldExist) {
    const host = await context.newPage(); host.setDefaultTimeout(5000);
    try {
      await host.goto(`http://127.0.0.1:${server.address().port}`); await host.locator('#promptdeck-root').waitFor({ state: 'attached' });
      const field = host.getByLabel('Synthetic host draft');
      await field.fill('CONTROL'); await host.keyboard.press('End'); await host.keyboard.press('Enter');
      const nativeEnter = await field.inputValue() === 'CONTROL\n';
      const prefix = 'BEFORE\n', suffix = '\nAFTER';
      await field.fill(prefix + suffix); await field.evaluate((element, position) => element.setSelectionRange(position, position), prefix.length);
      await host.keyboard.type(';;' + draft.command.slice(1)); await pause(200);
      const rowPresent = await host.locator('.pd-title').filter({ hasText: draft.title }).count() > 0;
      const before = await field.inputValue(); const caret = await field.evaluate(element => element.selectionStart); await host.keyboard.press('Enter'); await pause(200);
      const after = await field.inputValue();
      const afterCaret = await field.evaluate(element => [element.selectionStart, element.selectionEnd]);
      const events = await host.evaluate(() => window.inputEvents);
      let dismissedNativeEnter = null;
      if (!shouldExist) {
        await host.keyboard.press('Escape'); await host.keyboard.press('Enter');
        dismissedNativeEnter = { value: await field.inputValue(), expected: before.slice(0, caret) + '\n' + before.slice(caret) };
        dismissedNativeEnter.observed = dismissedNativeEnter.value === dismissedNativeEnter.expected;
      }
      return { rowPresent, before, after, caretBefore: [caret, caret], caretAfter: afterCaret, events, nativeEnter, dismissedNativeEnter,
        pass: nativeEnter && (shouldExist ? rowPresent && after === prefix + expected + suffix : !rowPresent && after === before && afterCaret[0] === caret && afterCaret[1] === caret) };
    } finally { await host.close(); }
  }
  async function arm(mode, p = page) { await p.evaluate(mode => Object.assign(window.creationProbe, { mode, target: 'PROMPTS_SAVE', seen: 0, release: null, writes: [] }), mode); }
  const transportControl = await page.evaluate(async () => {
    const control = {};
    for (const mode of ['failure', 'hold', 'uncertain']) {
      Object.assign(window.creationProbe, { mode, target: 'PROMPTS_LIST', seen: 0, release: null });
      const pending = new Promise(resolve => chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' }, reply => resolve({ reply, error: chrome.runtime.lastError?.message })));
      if (mode === 'hold') window.creationProbe.release();
      const result = await pending;
      control[mode] = window.creationProbe.seen === 1 && (mode === 'failure' ? !result.reply.ok : result.reply.ok) && (mode !== 'uncertain' || Boolean(result.error));
    }
    return control;
  });
  if (!Object.values(transportControl).every(Boolean)) throw Error('Transport control failed');
  for (const scenario of scenarios) {
    await reset();
    const checks = {}, detail = { id: scenario.id, syntheticTransport: ['held', 'failure', 'uncertain', 'refresh-failure', 'late', 'invalidation-failure'].includes(scenario.kind) };
    if (scenario.kind === 'import') {
      const legacy = { ...baseline, id: 'legacy-empty', title: 'Legacy imported empty', command: '/legacy-empty', body: '',
        versions: [{ ...baseline.versions[0], promptId: 'legacy-empty', content: '', changelog: 'Imported historic empty', createdAt: timestamp }] };
      await page.locator('input[type="file"]').setInputFiles({ name: 'synthetic-legacy.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ kind: 'promptdeck.backup', schemaVersion: 1, appVersion: '0.1.0', exportedAt: timestamp, data: { prompts: [legacy], settings } })) });
      await button(page, 'Apply import').click(); await pause(350);
      detail.saved = await recordByCommand(legacy.command);
      checks.importedEmptyPreserved = Boolean(detail.saved) && contentOf(detail.saved) === '' && detail.saved.versions.length === 1;
      detail.palette = await palette(legacy, '', true); checks.reusable = detail.palette.pass;
    } else {
      const draft = await newDraft(); detail.newDraft = draft; detail.afterNew = await list(); detail.newWrites = await writes(page);
      checks.noProvisionalRecord = detail.afterNew.length === 1 && !detail.afterNew.some(prompt => prompt.command === draft.command);
      if (scenario.kind === 'abandon') {
        if (scenario.departure === 'sidebar') await select(page, baseline); else await page.reload();
        await page.reload(); await title(page).waitFor();
        detail.saved = await list(); checks.abandonedAbsent = detail.saved.length === 1;
        detail.palette = await palette(draft, '', false); checks.noEmptyHit = detail.palette.pass;
      } else if (scenario.kind === 'leave') {
        await metadata(page, 'Local'); const before = await observe(page); let dialog = null;
        const onDialog = async current => { dialog = current.message(); if (scenario.choice === 'cancel') await current.dismiss(); else await current.accept(); };
        page.once('dialog', onDialog);
        if (scenario.route === 'sidebar') await button(page, `${baseline.title} ${baseline.command}`).click(); else await button(page, 'New prompt').click();
        await pause(250); page.off('dialog', onDialog); detail.dialog = dialog; detail.before = before; detail.after = await observe(page);
        checks.explicitChoice = Boolean(dialog) && /discard|unsaved/i.test(dialog);
        checks.choiceApplied = scenario.choice === 'cancel' ? isDeepStrictEqual(before, detail.after) : scenario.route === 'sidebar' ? detail.after.command === baseline.command : detail.after.body === '';
        checks.noAbandonedWrite = (await list()).length === 1;
      } else if (scenario.kind === 'surfaces') {
        await title(page).fill('Unsaved local title'); await body(page).fill('Unsaved local body Ω');
        const peer = await newManager(); detail.peerText = await peer.locator('body').innerText(); await peer.close();
        checks.otherTabExcludesDraft = !detail.peerText.includes('Unsaved local title') && !detail.peerText.includes(draft.command);
        checks.markdownUnavailable = !await button(page, 'Export selected Markdown').count() || !await button(page, 'Export selected Markdown').isEnabled();
        const pending = page.waitForEvent('download'); await button(page, 'Export backup').click();
        const download = await pending; detail.backup = JSON.parse(await readFile(await download.path(), 'utf8'));
        checks.backupExcludesDraft = detail.backup.data.prompts.length === 1 && detail.backup.data.prompts[0].id === baseline.id;
        detail.visible = await page.locator('body').innerText(); checks.localNotice = /this tab/i.test(detail.visible) && !/was deleted from the saved library/.test(detail.visible);
      } else if (scenario.kind === 'first' || scenario.kind === 'metadata' || scenario.kind === 'history' || scenario.kind === 'delete') {
        const text = scenario.body ?? (scenario.kind === 'history' ? 'Real first body Ω\n' : 'Metadata {{subject}}\nline two \t\n');
        if (['metadata', 'delete'].includes(scenario.kind)) await metadata(page, 'Metadata'); else await body(page).fill(text);
        detail.submitted = await observe(page); await save(); detail.firstSaved = await recordByCommand(draft.command);
        checks.oneRealV1 = detail.firstSaved?.versions.length === 1 && detail.firstSaved.versions[0].id === 'v1' && contentOf(detail.firstSaved) === detail.submitted.body;
        if (scenario.kind === 'metadata') checks.metadataPreserved = detail.firstSaved?.variables.subject?.defaultValue === 'Metadata default Ω' && detail.firstSaved.variables.subject.inputKind === 'textarea' && detail.firstSaved.variants[0]?.content === 'Metadata variant content Ω\n' && detail.firstSaved.variants[0]?.name === 'Metadata variant' && detail.firstSaved.variants[0]?.suffix === 'metadata' && detail.firstSaved.versions.at(-1)?.changelog === 'Metadata note';
        if (scenario.kind === 'history') {
          await body(page).fill('Real second body Ω\n'); await save(); detail.secondSaved = await recordByCommand(draft.command);
          checks.exactRealHistory = detail.secondSaved?.versions.length === 2 && detail.secondSaved.versions[0].content === text && contentOf(detail.secondSaved) === 'Real second body Ω\n';
        } else if (scenario.kind === 'delete') {
          const target = detail.firstSaved; await metadata(page, 'Later');
          detail.savedMinorControlPresent = await page.getByLabel('Minor edit without version', { exact: true }).count() === 1;
          if (!detail.savedMinorControlPresent) throw Error('Saved-first deletion control requires the existing saved-editor minor checkbox');
          await page.getByLabel('Minor edit without version', { exact: true }).check();
          detail.before = await observe(page); const peer = await newManager(); await select(peer, target);
          peer.once('dialog', dialog => dialog.accept()); await button(peer, 'Delete').click(); await pause(350); await peer.close(); await pause(350);
          detail.after = await observe(page); detail.visible = await page.locator('body').innerText();
          checks.sixFieldsRetained = isDeepStrictEqual(detail.before, detail.after);
          checks.savedDeletedDraftProtected = !(await recordByCommand(draft.command)) && /deleted.*saved library/i.test(detail.visible) && !await button(page, 'Save').isEnabled();
        } else {
          detail.palette = await palette({ command: draft.command, title: detail.firstSaved.title }, detail.submitted.body, true); checks.reuseExact = detail.palette.pass;
          detail.afterUse = await recordByCommand(draft.command); checks.usageRecorded = detail.afterUse?.useCount === (detail.firstSaved.useCount ?? 0) + 1;
        }
      } else if (scenario.kind === 'collision') {
        const peer = await newManager(); const otherDraft = await newDraft(peer);
        await command(page).fill('/first-save-collision'); await body(page).fill('First owner body');
        if (scenario.collision === 'alias') {
          await command(peer).fill('/second-owner'); await peer.getByLabel('Aliases', { exact: true }).fill('/FIRST-SAVE-COLLISION');
        } else await command(peer).fill(scenario.collision === 'case' ? '/FIRST-SAVE-COLLISION' : '/first-save-collision');
        await body(peer).fill('Second contender body');
        await save(page); detail.owner = await recordByCommand('/first-save-collision'); await button(peer, 'Save').click(); await pause(350);
        detail.peer = await observe(peer); detail.peerVisible = await peer.locator('body').innerText(); detail.saved = await list();
        checks.collisionNoOverwrite = detail.saved.filter(prompt => prompt.command === '/first-save-collision').length === 1 && contentOf(await recordByCommand('/first-save-collision')) === 'First owner body';
        checks.contenderRetainedWithFeedback = detail.peer.body === 'Second contender body' && /collision|already|choose.*command|conflict/i.test(detail.peerVisible);
        await command(peer).fill('/first-save-resolved'); await peer.getByLabel('Aliases', { exact: true }).fill(''); await save(peer); detail.resolved = await recordByCommand('/first-save-resolved');
        checks.explicitResolutionCreatesOwnV1 = detail.resolved?.versions.length === 1 && contentOf(detail.resolved) === 'Second contender body' && contentOf(await recordByCommand('/first-save-collision')) === 'First owner body';
        detail.otherDraft = otherDraft; await peer.close();
      } else if (scenario.kind === 'held') {
        await metadata(page, 'Submitted'); detail.submitted = await observe(page); await arm('hold'); await button(page, 'Save').click();
        await page.waitForFunction(() => typeof window.creationProbe.release === 'function'); await metadata(page, 'Later'); detail.later = await observe(page);
        await page.evaluate(() => window.creationProbe.release()); await page.getByText('Saved locally', { exact: true }).first().waitFor(); await pause(300);
        detail.after = await observe(page); detail.saved = await recordByCommand(draft.command); detail.writes = await writes(page);
        checks.submittedOnlyCommitted = detail.saved?.versions.length === 1 && contentOf(detail.saved) === detail.submitted.body && detail.saved.title === detail.submitted.title;
        checks.laterDraftRetained = isDeepStrictEqual({ ...detail.later, minor: detail.later.minor ?? false }, { ...detail.after, minor: detail.after.minor ?? false });
        await save(); detail.nextSaved = await recordByCommand(draft.command); checks.nextSaveRealV2 = detail.nextSaved?.versions.length === 2 && contentOf(detail.nextSaved) === detail.later.body;
      } else if (scenario.kind === 'late') {
        await body(page).fill('Late submitted first body'); await arm('hold'); await button(page, 'Save').click();
        await page.waitForFunction(() => typeof window.creationProbe.release === 'function');
        let dialog = null; const onDialog = async current => { dialog = current.message(); await current.accept(); }; page.once('dialog', onDialog);
        if (scenario.route === 'sidebar') await button(page, `${baseline.title} ${baseline.command}`).click(); else await button(page, 'New prompt').click();
        await pause(200); page.off('dialog', onDialog); detail.departure = await observe(page); detail.dialog = dialog;
        await page.evaluate(() => window.creationProbe.release()); await pause(450);
        detail.after = await observe(page); detail.saved = await recordByCommand(draft.command); detail.writes = await writes(page);
        checks.departureRetained = isDeepStrictEqual(detail.departure, detail.after) && (scenario.route === 'sidebar' ? detail.after.command === baseline.command : detail.after.body === '');
        checks.exactOneLateCommit = detail.writes.length === 1 && detail.saved?.versions.length === 1 && contentOf(detail.saved) === 'Late submitted first body';
      } else if (scenario.kind === 'invalidation-failure') {
        await body(page).fill('Durably committed before invalidation failure'); const before = await observe(page);
        await worker.evaluate(() => {
          const native = chrome.storage.local.set.bind(chrome.storage.local);
          globalThis.creationInvalidation = { triggered: false, restore: () => { chrome.storage.local.set = native; } };
          chrome.storage.local.set = (items, ...args) => {
            if (Object.hasOwn(items, 'promptdeck.state')) {
              globalThis.creationInvalidation.triggered = true; chrome.storage.local.set = native;
              throw Error('Synthetic notification failure after database commit');
            }
            return native(items, ...args);
          };
        });
        await page.evaluate(() => { window.creationProbe.writes = []; });
        try { await button(page, 'Save').click(); await pause(450); }
        finally { detail.notificationTriggered = await worker.evaluate(() => { const state = globalThis.creationInvalidation; state.restore(); return state.triggered; }); }
        detail.after = await observe(page); detail.saved = await recordByCommand(draft.command); detail.visible = await page.locator('body').innerText(); detail.feedback = await feedback(page); detail.writes = await writes(page);
        checks.notificationAfterCommitReached = detail.notificationTriggered;
        checks.durableSingleV1 = detail.saved?.versions.length === 1 && contentOf(detail.saved) === before.body && detail.writes.length === 1;
        checks.retainedWithKnownCommitFeedback = detail.after.body === before.body && /saved|committed/i.test(detail.feedback) && /notification|refresh|update/i.test(detail.feedback) && !/save failed|failed to save|could not be confirmed/i.test(detail.feedback);
      } else if (scenario.kind === 'refresh-failure') {
        await body(page).fill('Committed despite refresh failure'); const before = await observe(page); await arm('refresh-failure');
        await button(page, 'Save').click(); await pause(450); detail.after = await observe(page); detail.saved = await recordByCommand(draft.command); detail.visible = await page.locator('body').innerText(); detail.feedback = await feedback(page); detail.writes = await writes(page);
        checks.oneRealCommit = detail.writes.length === 1 && detail.saved?.versions.length === 1 && contentOf(detail.saved) === before.body;
        checks.draftNotReplaced = detail.after.body === before.body && detail.after.command === before.command;
        checks.acknowledgedRefreshFeedback = /saved|committed/i.test(detail.feedback) && /refresh|reload|load/i.test(detail.feedback) && !/failed before commit|could not be confirmed/i.test(detail.feedback);
      } else if (scenario.kind === 'failure' || scenario.kind === 'uncertain') {
        await body(page).fill('Explicit first Save body Ω'); const before = await observe(page); await arm(scenario.kind);
        await button(page, 'Save').click(); await pause(400); detail.after = await observe(page); detail.visible = await page.locator('body').innerText(); detail.saved = await recordByCommand(draft.command); detail.writes = await writes(page);
        detail.feedback = await feedback(page);
        checks.oneAttemptNoReplay = detail.writes.length === 1;
        checks.draftRetained = isDeepStrictEqual(before, detail.after);
        if (scenario.kind === 'failure') {
          checks.noPrecommitRecord = !detail.saved; checks.actionableFailure = /failed|try again|retry/i.test(detail.visible);
          await save(); detail.retried = await recordByCommand(draft.command); checks.explicitRetrySingleV1 = detail.retried?.versions.length === 1 && contentOf(detail.retried) === before.body;
        } else {
          checks.actualSingleCommit = detail.saved?.versions.length === 1 && contentOf(detail.saved) === before.body;
          checks.unconfirmedNotice = /could not be confirmed|unconfirmed|reload.*check|check.*saved/i.test(detail.feedback);
          await page.reload(); await title(page).waitFor(); detail.afterReconcile = await recordByCommand(draft.command);
          checks.readOnlyReconcile = isDeepStrictEqual(detail.saved, detail.afterReconcile);
        }
      }
    }
    results.push({ ...detail, checks, pass: Object.values(checks).every(Boolean) });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  const paths = ['manifest.json', 'background/index.js', 'content/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(name => /^options-.*\.js$/.test(name)).map(name => 'assets/' + name)];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const report = { revision, dist, evidenceType: 'synthetic-actual-browser-first-save-journeys', browser: context.browser()?.version(), node: process.version,
    artifacts, scenarioSha256: hash(scenarioBytes), runnerSha256: hash(runnerBytes), transportControl,
    passed: results.filter(result => result.pass).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ passed: report.passed, total: report.total, checks: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally {
  await context?.close(); await new Promise(done => server.close(done)); await rm(temporary, { recursive: true, force: true });
}
