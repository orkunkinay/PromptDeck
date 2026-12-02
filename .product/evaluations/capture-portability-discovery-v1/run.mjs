import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE FULL_REVISION OUTPUT');
const source = resolve(sourceArg);
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-capture-portability-'));
const artifactDirectory = resolve(output + '.artifacts');
await mkdir(artifactDirectory, { recursive: true });
const blockedPath = resolve(temporary, 'empty-executable-path');
await mkdir(blockedPath);
const library = resolve(temporary, 'destination-library.json');
const executable = resolve(source, 'bin/promptdeck.mjs');
const hash = value => createHash('sha256').update(value).digest('hex');
const fixture = {
  title: 'Portable review plan', command: '/portable-review-plan', alias: '/handoff-check',
  defaultValue: 'the portable research plan',
  firstBody: 'Assess {{subject}} carefully.\nKeep the reasoning local.\n',
  secondBody: 'Review {{subject}} for missing assumptions.\nReturn two actions.\n',
  firstDefaultOutput: 'Assess the portable research plan carefully.\nKeep the reasoning local.\n',
  secondDefaultOutput: 'Review the portable research plan for missing assumptions.\nReturn two actions.\n',
  overrideOutput: 'Review a new context for missing assumptions.\nReturn two actions.\n'
};
const report = {
  source, revision, evidenceType: 'informed synthetic actual browser authoring, backup download and packaged CLI handoff',
  node: process.version, fixture,
  runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))),
  cliSha256: hash(await readFile(executable)), sourceContentSha256: hash(await readFile(resolve(source, 'dist/content/index.js'))),
  stages: [], cli: [], pageErrors: [], assumptions: [
    'An informed operator knows the built CLI is available and chooses an explicit destination library path.',
    'Browser automation saves the normal download to an owned temporary handoff path; OS download UI is not exercised.'
  ]
};
let context;
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const persist = async () => writeFile(output, JSON.stringify({ ...report, incomplete: true }, null, 2) + '\n');
function runCli(args) {
  const result = spawnSync(process.execPath, [executable, ...args, '--library', library], {
    env: { ...process.env, PATH: blockedPath, PROMPTDECK_LIBRARY: library },
    encoding: null, timeout: 10000
  });
  const stdout = result.stdout ?? Buffer.alloc(0);
  const stderr = result.stderr ?? Buffer.alloc(0);
  const entry = {
    args, explicitLibrary: library, status: result.status, signal: result.signal,
    stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8'),
    stdoutBytes: stdout.length, stdoutSha256: hash(stdout),
    stderrBytes: stderr.length, stderrSha256: hash(stderr),
    ...(result.error ? { error: String(result.error) } : {})
  };
  report.cli.push(entry);
  return entry;
}
try {
  context = await chromium.launchPersistentContext(resolve(temporary, 'profile'), {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: ['--disable-extensions-except=' + resolve(source, 'dist'), '--load-extension=' + resolve(source, 'dist')]
  });
  report.browser = context.browser()?.version();
  await context.addInitScript(() => {
    window.portabilityClipboardAttempts = [];
    const denied = async name => {
      window.portabilityClipboardAttempts.push(name);
      throw Error('Owned portability discovery blocks clipboard');
    };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: {
        read: async () => denied('read'), readText: async () => denied('readText'),
        write: async () => denied('write'), writeText: async () => denied('writeText')
      }
    });
    const original = document.execCommand?.bind(document);
    document.execCommand = (name, ...args) => {
      if (/copy|cut|paste/i.test(String(name))) { window.portabilityClipboardAttempts.push('execCommand:' + name); return false; }
      return original?.(name, ...args) ?? false;
    };
    for (const name of ['copy', 'cut', 'paste']) document.addEventListener(name, event => {
      window.portabilityClipboardAttempts.push('DOM:' + name);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    window.portabilityClipboardGuard = true;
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
    const result = await manager.evaluate(message => chrome.runtime.sendMessage(message), message);
    if (!result?.ok) throw Error('Actual runtime error: ' + JSON.stringify(result));
    return result.data;
  };
  const list = () => send({ type: 'PROMPTS_LIST' });
  const observeFields = async () => ({
    title: await title.inputValue(), command: '/' + (await command.inputValue()).replace(/^\//, ''),
    aliases: await manager.getByLabel('Aliases', { exact: true }).inputValue(),
    body: await body.inputValue(),
    defaultValue: await manager.getByLabel('Default value for subject', { exact: true }).count()
      ? await manager.getByLabel('Default value for subject', { exact: true }).inputValue() : null
  });
  async function waitSaved(content, versions) {
    await manager.waitForFunction(async ({ command, content, versions }) => {
      const response = await chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' });
      const prompt = response?.data?.find(prompt => prompt.command === command);
      return response?.ok && prompt?.versions.length === versions &&
        prompt.versions.find(version => version.id === prompt.defaultVersionId)?.content === content;
    }, { command: fixture.command, content, versions });
    await pause(100);
    return (await list()).find(prompt => prompt.command === fixture.command);
  }

  report.stages.push({
    stage: 'manager-entry', visibleActions: await manager.getByRole('button').allTextContents(),
    newLabel: await manager.getByRole('button', { name: 'New prompt', exact: true }).getAttribute('aria-label')
  });
  await manager.getByRole('button', { name: 'New prompt', exact: true }).click();
  await manager.locator('[data-pd-editor-new]').waitFor();
  await title.fill(fixture.title);
  await command.fill(fixture.command.slice(1));
  await manager.getByLabel('Aliases', { exact: true }).fill(fixture.alias);
  await body.fill(fixture.firstBody);
  await manager.getByLabel('Default value for subject', { exact: true }).fill(fixture.defaultValue);
  await manager.getByLabel('Changelog', { exact: true }).fill('Initial research plan');
  report.stages.push({ stage: 'first-authored-draft', fields: await observeFields() });
  await manager.getByRole('button', { name: 'Save', exact: true }).click();
  report.firstSaved = await waitSaved(fixture.firstBody, 1);
  report.stages.push({ stage: 'first-save', saved: report.firstSaved, fields: await observeFields() });
  await persist();

  await body.fill(fixture.secondBody);
  await manager.getByLabel('Changelog', { exact: true }).fill('Clarified output');
  await manager.getByRole('button', { name: 'Save', exact: true }).click();
  report.secondSaved = await waitSaved(fixture.secondBody, 2);
  report.stages.push({ stage: 'second-save', saved: report.secondSaved, fields: await observeFields() });
  report.savedBeforeExport = await list();
  report.settingsBeforeExport = await send({ type: 'SETTINGS_GET' });

  const exportButton = manager.getByRole('button', { name: 'Export backup', exact: true });
  await exportButton.scrollIntoViewIfNeeded();
  const utilityText = await exportButton.locator('xpath=ancestor::*[contains(@class,"pd-sidebar-utilities")]').innerText();
  const buttonLabel = await exportButton.innerText();
  report.exportGuidance = {
    buttonLabel, utilityText, managerVisibleText: await manager.locator('body').innerText(),
    accessibility: await exportButton.ariaSnapshot(),
    visibleCommandField: await command.locator('xpath=ancestor::label').innerText()
  };
  await manager.screenshot({ path: resolve(artifactDirectory, 'export-handoff.png') });
  const pendingDownload = manager.waitForEvent('download');
  await exportButton.click();
  const download = await pendingDownload;
  const handoffPath = resolve(artifactDirectory, basename(download.suggestedFilename()));
  await download.saveAs(handoffPath);
  const bytes = await readFile(handoffPath);
  const backup = JSON.parse(bytes.toString('utf8'));
  report.download = {
    suggestedFilename: download.suggestedFilename(), handoffPath, bytes: bytes.length, sha256: hash(bytes),
    data: backup, fileError: await download.failure()
  };
  report.afterExport = { fields: await observeFields(), saved: await list(), settings: await send({ type: 'SETTINGS_GET' }) };
  await persist();

  report.destinationAbsentBeforeHelp = await access(library).then(() => false, () => true);
  const help = runCli(['--help']);
  report.destinationAbsentAfterHelp = await access(library).then(() => false, () => true);
  report.destinationGuidance = {
    status: help.status,
    importLine: help.stdout.split('\n').find(line => line.trim().startsWith('import ')),
    searchLine: help.stdout.split('\n').find(line => line.trim().startsWith('search ')),
    printLine: help.stdout.split('\n').find(line => line.trim().startsWith('print ')),
    strictLine: help.stdout.split('\n').find(line => line.trim().startsWith('--strict')),
    exactLine: help.stdout.split('\n').find(line => line.trim().startsWith('--exact')),
    libraryLine: help.stdout.split('\n').find(line => line.trim().startsWith('--library')),
    modeLine: help.stdout.split('\n').find(line => line.trim().startsWith('--mode'))
  };
  const imported = runCli(['import', handoffPath]);
  if (imported.status !== 0) throw Error('Actual CLI import failed: ' + imported.stderr);
  report.importedLibrary = JSON.parse(await readFile(library, 'utf8'));
  report.importedTarget = report.importedLibrary.prompts.find(prompt => prompt.command === fixture.command);
  const titleSearch = runCli(['search', fixture.title, '--json']);
  const aliasSearch = runCli(['search', fixture.alias, '--json']);
  const showAlias = runCli(['show', fixture.alias, '--json']);
  const defaultPrint = runCli(['print', fixture.alias, '--strict', '--exact']);
  const overridePrint = runCli(['print', fixture.alias, '--strict', '--exact', '--var', 'subject=a new context']);
  const oldVersion = report.firstSaved.defaultVersionId;
  const historicalPrint = runCli(['print', fixture.command + ':' + oldVersion, '--strict', '--exact']);
  report.resolution = {
    titleSearch: titleSearch.status === 0 ? JSON.parse(titleSearch.stdout) : null,
    aliasSearch: aliasSearch.status === 0 ? JSON.parse(aliasSearch.stdout) : null,
    aliasShow: showAlias.status === 0 ? JSON.parse(showAlias.stdout) : null
  };
  report.clipboard = await manager.evaluate(() => ({
    installed: window.portabilityClipboardGuard, attempts: structuredClone(window.portabilityClipboardAttempts)
  }));
  report.checks = {
    twoActualVersions: report.secondSaved.versions.length === 2 && report.secondSaved.defaultVersionId !== oldVersion,
    browserTitleAliasDefault: report.secondSaved.title === fixture.title && report.secondSaved.aliases.includes(fixture.alias) &&
      report.secondSaved.variables.subject.defaultValue === fixture.defaultValue,
    backupSavedPromptsExact: isDeepStrictEqual(backup.data.prompts, report.savedBeforeExport),
    backupSavedSettingsExact: isDeepStrictEqual(backup.data.settings, report.settingsBeforeExport),
    exportReadOnly: isDeepStrictEqual(report.savedBeforeExport, report.afterExport.saved) &&
      isDeepStrictEqual(report.settingsBeforeExport, report.afterExport.settings),
    helpLeavesDestinationAbsent: report.destinationAbsentBeforeHelp && report.destinationAbsentAfterHelp,
    actualImportSucceeded: imported.status === 0,
    importedTargetExact: isDeepStrictEqual(report.secondSaved, report.importedTarget),
    titleRetrieval: report.resolution.titleSearch?.some(prompt => prompt.id === report.secondSaved.id && prompt.title === fixture.title),
    aliasRetrieval: report.resolution.aliasSearch?.some(prompt => prompt.id === report.secondSaved.id && prompt.aliases.includes(fixture.alias)),
    aliasDefaultVersion: report.resolution.aliasShow?.defaultVersionId === report.secondSaved.defaultVersionId &&
      report.resolution.aliasShow?.resolved.content === fixture.secondBody,
    strictDefaultOutput: defaultPrint.status === 0 && defaultPrint.stdout === fixture.secondDefaultOutput,
    strictOverrideOutput: overridePrint.status === 0 && overridePrint.stdout === fixture.overrideOutput,
    strictHistoricalOutput: historicalPrint.status === 0 && historicalPrint.stdout === fixture.firstDefaultOutput,
    zeroClipboard: report.clipboard.installed && report.clipboard.attempts.length === 0
  };
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
  report.profileAndLibraryRemoved = await access(temporary).then(() => false, () => true);
  report.browserClosed = true;
}
report.passedChecks = Object.values(report.checks ?? {}).filter(Boolean).length;
report.totalChecks = Object.keys(report.checks ?? {}).length;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  error: report.error, passedChecks: report.passedChecks, totalChecks: report.totalChecks,
  checks: report.checks, download: report.download && { filename: report.download.suggestedFilename, bytes: report.download.bytes, sha256: report.download.sha256 },
  cli: report.cli.map(({ args, status, stdoutBytes, stderr }) => ({ args, status, stdoutBytes, stderr })),
  profileAndLibraryRemoved: report.profileAndLibraryRemoved, browserClosed: report.browserClosed
}, null, 2));
