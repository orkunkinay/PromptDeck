import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, cp, readFile, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE FULL_REVISION OUTPUT');
const source = resolve(sourceArg);
const here = dirname(fileURLToPath(import.meta.url));
const priorFolder = resolve(here, '../capture-portability-discovery-v1');
const backupPath = resolve(priorFolder, 'downloaded-backup.json');
const backupBytes = await readFile(backupPath);
const backup = JSON.parse(backupBytes.toString('utf8'));
const previous = JSON.parse(await readFile(resolve(priorFolder, 'discovery.json')));
const hash = value => createHash('sha256').update(value).digest('hex');
const targetFixture = backup.data.prompts.find(prompt => prompt.aliases.includes('/handoff-check'));
if (!targetFixture) throw Error('Authored portability fixture missing');
const expectedRaw = targetFixture.versions.find(version => version.id === targetFixture.defaultVersionId).content;
const earlierStrict = previous.cli.find(result => result.args[0] === 'print' && result.args[1] === '/handoff-check' && result.args.includes('--strict') && !result.args.includes('--var'));
const executable = resolve(source, 'bin/promptdeck.mjs');
const executableBytes = await readFile(executable);
if (hash(backupBytes) !== previous.download.sha256 || hash(executableBytes) !== previous.cliSha256) throw Error('Earlier strict comparison artifact mismatch');
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-browser-template-'));
const extension = resolve(temporary, 'extension');
const executablePath = resolve(temporary, 'empty-executable-path');
await mkdir(executablePath);
const library = resolve(temporary, 'cli-library.json');
const artifactDirectory = resolve(output + '.artifacts');
await mkdir(artifactDirectory, { recursive: true });
const content = await readFile(resolve(source, 'dist/content/index.js'));
const prefix = await readFile(resolve(here, 'clipboard-prefix.js'));
await cp(resolve(source, 'dist'), extension, { recursive: true });
await writeFile(resolve(extension, 'content/index.js'), Buffer.concat([prefix, Buffer.from('\n'), content]));
const server = createServer((_request, response) => {
  response.setHeader('content-type', 'text/html');
  response.end('<!doctype html><title>Owned template reuse fixture</title><textarea aria-label="Owned template editor"></textarea>');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const control = { title: 'Literal local step', command: '/literal-local-step', body: 'State the next local step.\n' };
const readme = await readFile(resolve(source, 'README.md'), 'utf8');
const readmeLines = readme.split('\n');
const report = {
  source, revision, evidenceType: 'synthetic actual headless browser template insertion contrasted with explicit packaged CLI modes',
  node: process.version, runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))),
  clipboardPrefixSha256: hash(prefix), productionContentSha256: hash(content), cliSha256: hash(executableBytes),
  importedBackupSha256: hash(backupBytes), expectedRaw, control, browser: [], cli: [], pageErrors: [],
  earlierStrict: {
    evidence: '.product/evaluations/capture-portability-discovery-v1/discovery.json',
    backupSha256: previous.download.sha256, cliSha256: previous.cliSha256, result: earlierStrict
  },
  documentation: {
    sourceSha256: hash(readme), excerpts: readmeLines.flatMap((text, index) =>
      /Detects.*placeholder|--var name=value|tokens for.*print.*copy|placeholders intact|When a prompt contains/.test(text)
        ? [{ line: index + 1, text, followingLine: readmeLines[index + 1] }] : [])
  }
};
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
let context;
function cli(args) {
  const processResult = spawnSync(process.execPath, [executable, ...args, '--library', library], {
    env: { ...process.env, PATH: executablePath, PROMPTDECK_LIBRARY: library },
    encoding: null, timeout: 10000
  });
  const stdout = processResult.stdout ?? Buffer.alloc(0);
  const result = {
    args, status: processResult.status, signal: processResult.signal,
    stdout: stdout.toString('utf8'), stderr: processResult.stderr?.toString('utf8') ?? '',
    stdoutBytes: stdout.length, stdoutSha256: hash(stdout),
    ...(processResult.error ? { error: String(processResult.error) } : {})
  };
  report.cli.push(result);
  return result;
}
try {
  context = await chromium.launchPersistentContext(resolve(temporary, 'profile'), {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
  });
  report.chromium = context.browser()?.version();
  await context.addInitScript(() => {
    window.templateClipboardAttempts = [];
    const blocked = async name => { window.templateClipboardAttempts.push(name); throw Error('Template discovery blocks clipboard'); };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: {
        read: async () => blocked('read'), readText: async () => blocked('readText'),
        write: async () => blocked('write'), writeText: async () => blocked('writeText')
      }
    });
    const original = document.execCommand?.bind(document);
    document.execCommand = (name, ...args) => {
      if (/copy|cut|paste/i.test(String(name))) { window.templateClipboardAttempts.push('execCommand:' + name); return false; }
      return original?.(name, ...args) ?? false;
    };
    for (const name of ['copy', 'cut', 'paste']) window.addEventListener(name, event => {
      window.templateClipboardAttempts.push('DOM:' + name);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    window.templateClipboardGuard = true;
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const manager = await context.newPage();
  manager.setDefaultTimeout(5000);
  manager.on('pageerror', error => report.pageErrors.push(String(error)));
  await manager.goto('chrome-extension://' + new URL(worker.url()).host + '/src/options/index.html');
  const title = manager.getByLabel('Prompt title', { exact: true });
  const body = manager.getByLabel('Prompt content', { exact: true });
  const command = manager.getByLabel('Command', { exact: true });
  await title.waitFor();
  const send = async message => {
    const response = await manager.evaluate(message => chrome.runtime.sendMessage(message), message);
    if (!response?.ok) throw Error('Actual runtime request failed: ' + JSON.stringify(response));
    return response.data;
  };
  const list = () => send({ type: 'PROMPTS_LIST' });
  await manager.locator('input[type="file"]').setInputFiles(backupPath);
  const dialog = manager.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Apply import', exact: true }).waitFor();
  report.importPreview = { text: await dialog.innerText(), backupFilename: backupPath.split('/').at(-1) };
  await dialog.getByRole('button', { name: 'Apply import', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await manager.waitForFunction(async id => {
    const response = await chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' });
    return response?.ok && response.data.some(prompt => prompt.id === id);
  }, targetFixture.id);
  await manager.getByRole('button', { name: targetFixture.title + ' ' + targetFixture.command, exact: true }).click();
  await title.waitFor();
  await manager.waitForFunction(title => document.querySelector('[aria-label="Prompt title"]')?.value === title, targetFixture.title);
  const literalContract = 'This text is inserted exactly as saved. Placeholder tokens like {{paper_text}} are preserved.';
  const placeholderContract = 'Detected from double-brace tokens. They are not prompted for during insertion; they remain in the prompt text.';
  await manager.getByText(placeholderContract, { exact: true }).scrollIntoViewIfNeeded();
  report.browserContract = {
    literal: await manager.getByText(literalContract, { exact: true }).innerText(),
    placeholders: await manager.getByText(placeholderContract, { exact: true }).innerText(),
    defaultValue: await manager.getByLabel('Default value for subject', { exact: true }).inputValue(),
    actualBody: await body.inputValue(), actualCanonical: '/' + (await command.inputValue()).replace(/^\//, ''),
    visibleDefaultField: await manager.getByLabel('Default value for subject', { exact: true }).isVisible()
  };
  await manager.screenshot({ path: resolve(artifactDirectory, 'browser-placeholder-contract.png') });
  const authored = prompts => prompts.map(({ usageCount, useCount, lastUsedAt, hostUseStats, ...fields }) => fields);
  const guards = page => page.evaluate(() => ({
    main: structuredClone(window.templateClipboardAttempts ?? []),
    installed: window.templateClipboardGuard,
    isolated: JSON.parse(document.documentElement.getAttribute('data-template-reuse-isolated-clipboard') ?? '[]'),
    isolatedInstalled: document.documentElement.getAttribute('data-template-reuse-isolated-guard')
  }));

  async function insert(cue, expectedPrompt, expectedBody) {
    const host = await context.newPage();
    host.setDefaultTimeout(5000);
    await host.goto('http://127.0.0.1:' + server.address().port + '/');
    await host.waitForFunction(() => document.documentElement.getAttribute('data-template-reuse-isolated-guard') === 'installed');
    const field = host.getByLabel('Owned template editor', { exact: true });
    const prefix = 'BEFORE\n', suffix = '\nAFTER';
    const before = await list();
    await field.fill(prefix + suffix);
    await field.evaluate((element, offset) => { element.focus(); element.setSelectionRange(offset, offset); }, prefix.length);
    await host.keyboard.type(cue);
    await host.waitForFunction(title => document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-title')?.textContent === title, expectedPrompt.title);
    const palette = await host.locator('.pd-root').innerText();
    await host.keyboard.press('Enter');
    await pause(250);
    const after = await list();
    const state = await field.evaluate(element => ({
      value: element.value, caret: [element.selectionStart, element.selectionEnd],
      focused: document.activeElement === element
    }));
    const beforePrompt = before.find(prompt => prompt.id === expectedPrompt.id);
    const afterPrompt = after.find(prompt => prompt.id === expectedPrompt.id);
    const clipboard = await guards(host);
    const caret = prefix.length + expectedBody.length;
    const result = {
      cue, palette, expectedBody, actualBody: state.value.slice(prefix.length, state.value.length - suffix.length),
      field: state, before, after, clipboard, checks: {
        expectedLiteralBody: state.value === prefix + expectedBody + suffix,
        exactCaret: isDeepStrictEqual(state.caret, [caret, caret]),
        focusedEditor: state.focused,
        onePersistedUse: afterPrompt.usageCount === beforePrompt.usageCount + 1 &&
          afterPrompt.useCount === (beforePrompt.useCount || beforePrompt.usageCount || 0) + 1,
        savedAuthoringExact: isDeepStrictEqual(authored(before), authored(after)),
        zeroClipboard: clipboard.installed && clipboard.main.length === 0 &&
          clipboard.isolatedInstalled === 'installed' && clipboard.isolated.length === 0
      }
    };
    report.browser.push(result);
    await host.close();
  }
  const imported = (await list()).find(prompt => prompt.id === targetFixture.id);
  report.importedTarget = imported;
  await insert(';;handoff-check', imported, expectedRaw);

  await manager.getByRole('button', { name: 'New prompt', exact: true }).click();
  await manager.locator('[data-pd-editor-new]').waitFor();
  await title.fill(control.title);
  await command.fill(control.command.slice(1));
  await body.fill(control.body);
  await manager.getByRole('button', { name: 'Save', exact: true }).click();
  await manager.waitForFunction(async command => {
    const response = await chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' });
    return response?.ok && response.data.some(prompt => prompt.command === command);
  }, control.command);
  const plain = (await list()).find(prompt => prompt.command === control.command);
  await insert(';;' + control.command.slice(1), plain, control.body);

  const importedCli = cli(['import', backupPath]);
  const plainTarget = cli(['print', '/handoff-check', '--exact']);
  const addedControl = cli(['add', control.command, '--title', control.title, '--content', control.body]);
  const strictControl = cli(['print', control.command, '--strict', '--exact']);
  report.managerClipboard = await guards(manager);
  report.checks = {
    actualBackupImported: importedCli.status === 0 && imported.variables.subject.defaultValue === targetFixture.variables.subject.defaultValue,
    browserMatchesDocumentedRawContract: report.browser[0].actualBody === expectedRaw &&
      report.browser[0].actualBody.includes('{{subject}}') && !report.browser[0].actualBody.includes(targetFixture.variables.subject.defaultValue),
    plainCliMatchesBrowser: plainTarget.status === 0 && plainTarget.stdout === report.browser[0].actualBody,
    earlierStrictUsesDefault: earlierStrict.status === 0 && earlierStrict.stdout === previous.fixture.secondDefaultOutput &&
      earlierStrict.stdout !== report.browser[0].actualBody,
    variableFreeBothExact: addedControl.status === 0 && strictControl.status === 0 &&
      strictControl.stdout === control.body && report.browser[1].actualBody === control.body,
    browserTemplateInsertionChecks: Object.values(report.browser[0].checks).every(Boolean),
    browserPlainInsertionChecks: Object.values(report.browser[1].checks).every(Boolean),
    managerZeroClipboard: report.managerClipboard.installed && report.managerClipboard.main.length === 0
  };
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  await context?.close();
  await new Promise(done => server.close(done));
  await rm(temporary, { recursive: true, force: true });
  report.profileAndLibraryRemoved = await access(temporary).then(() => false, () => true);
  report.browserClosed = true;
  report.serverClosed = !server.listening;
}
report.passedChecks = Object.values(report.checks ?? {}).filter(Boolean).length;
report.totalChecks = Object.keys(report.checks ?? {}).length;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  error: report.error, passedChecks: report.passedChecks, totalChecks: report.totalChecks, checks: report.checks,
  browser: report.browser.map(({ cue, actualBody, checks }) => ({ cue, actualBody, checks })),
  cli: report.cli.map(({ args, status, stdout, stderr }) => ({ args, status, stdout, stderr })),
  cleanup: { profileAndLibraryRemoved: report.profileAndLibraryRemoved, browserClosed: report.browserClosed, serverClosed: report.serverClosed }
}, null, 2));
