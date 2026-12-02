import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, cp, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import net from 'node:net';
import { prompts, settings, cases } from './fixture.mjs';
const [sourceArg, revision, output, executable = '/Applications/Visual Studio Code.app/Contents/MacOS/Code'] = process.argv.slice(2);
if (!output) throw Error('Usage: node run.mjs SOURCE FULL_REVISION OUTPUT [VSCODE_EXECUTABLE]');
const source = resolve(sourceArg), directory = await mkdtemp('/tmp/pd042-native-');
const port = await new Promise(resolve => { const server = net.createServer(); server.listen(0, '127.0.0.1', () => {
  const port = server.address().port; server.close(() => resolve(port)); }); });
const endpoint = `http://127.0.0.1:${port}`;
const hash = data => createHash('sha256').update(data).digest('hex');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let child, browser, exited = false, report = {}, verified = false;
let logs = '';
const rendererObservations = [];
try {
  const extension = resolve(directory, 'extension'); await mkdir(extension);
  await cp(resolve(source, 'extensions/vscode/dist'), resolve(extension, 'dist'), { recursive: true });
  await copyFile(resolve(source, 'extensions/vscode/package.json'), resolve(extension, 'package.json'));
  const original = await readFile(resolve(extension, 'dist/extension.js'), 'utf8');
  let clipboardSites = 0;
  const modified = original.replace(/\b(vscode\d*)\.env\.clipboard\.writeText\(/g, () => {
    clipboardSites++;
    return '(async (text) => { require("node:fs").appendFileSync(process.env.PD042_COPIES, JSON.stringify(text) + "\\n"); })(';
  });
  if (!clipboardSites) throw Error('No native clipboard boundary found');
  await writeFile(resolve(extension, 'dist/extension.js'), modified);
  const userData = resolve(directory, 'user-data'); await mkdir(resolve(userData, 'User'), { recursive: true });
  await writeFile(resolve(userData, 'User/settings.json'), JSON.stringify({ 'workbench.startupEditor': 'none', 'update.mode': 'none',
    'telemetry.telemetryLevel': 'off', 'extensions.ignoreRecommendations': true, 'workbench.editor.enablePreview': false }));
  const library = resolve(directory, 'library.json');
  await writeFile(library, JSON.stringify({ kind: 'promptdeck.library', schemaVersion: 1, updatedAt: '2026-03-12T13:00:00.000Z', prompts, settings }));
  await writeFile(resolve(directory, 'counter-cases.json'), JSON.stringify(cases));
  const env = { ...process.env, PROMPTDECK_LIBRARY: library, PD042_COORD: directory, PD042_RESULT: resolve(directory, 'native-result.json'),
    PD042_COPIES: resolve(directory, 'copies.jsonl'), PD042_SCENARIOS: resolve(directory, 'counter-cases.json') };
  delete env.ELECTRON_RUN_AS_NODE;
  child = spawn(executable, ['--user-data-dir', userData, '--extensions-dir', resolve(directory, 'extensions'),
    '--extensionDevelopmentPath=' + extension, '--extensionTestsPath=' + fileURLToPath(new URL('./probe.cjs', import.meta.url)),
    '--remote-debugging-port=' + port, '--remote-debugging-address=127.0.0.1', '--skip-welcome', '--skip-release-notes',
    '--disable-updates', '--new-window'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', data => { logs += data; }); child.stderr.on('data', data => { logs += data; });
  child.on('exit', () => { exited = true; }); child.on('error', error => { report.launchError = String(error); exited = true; });
  const deadline = Date.now() + 180000;
  let handled = -1;
  while (!exited && Date.now() < deadline) {
    let stage;
    try { stage = JSON.parse(await readFile(resolve(directory, 'stage.json'), 'utf8')); } catch { await pause(100); continue; }
    if (stage.sequence === handled) { await pause(50); continue; }
    const targets = await (await fetch(endpoint + '/json/list')).json();
    if (!targets.some(target => target.title === stage.title && target.url.startsWith('vscode-file://'))) throw Error('Isolated native renderer identity mismatch');
    if (!browser) browser = await chromium.connectOverCDP(endpoint);
    let page;
    for (const candidate of browser.contexts().flatMap(context => context.pages())) if (await candidate.title() === stage.title) page = candidate;
    if (!page) throw Error('Unique synthetic renderer not found');
    verified = true;
    const input = page.locator('.quick-input-widget input').first(); await input.waitFor({ state: 'visible', timeout: 5000 });
    await input.fill(stage.cue); await pause(250);
    const actualQuery = await input.inputValue();
    const locator = page.locator('.quick-input-widget .monaco-list-row');
    const rows = await locator.allTextContents();
    const selectedRow = await page.locator('.quick-input-widget .monaco-list-row.focused').first().textContent();
    if (!selectedRow.startsWith(stage.expectedPrefix)) throw Error('Unexpected selected canonical row');
    let selectedPrefixFound = true;
    if (stage.cancel) {
      await input.press('Escape');
    } else if (stage.selectPrefix) {
      const index = rows.findIndex(text => text.startsWith(stage.selectPrefix));
      selectedPrefixFound = index >= 0;
      if (index >= 0) {
        await locator.nth(index).click(); await pause(50);
        if (await input.isVisible() && await input.inputValue() === actualQuery) await input.press('Enter');
      }
      else await input.press('Escape');
    } else await input.press('Enter');
    await pause(150);
    const remains = await input.isVisible();
    const afterQuery = remains ? await input.inputValue() : null;
    const advancedAction = Boolean(stage.mayOpenAction && remains && afterQuery !== actualQuery);
    if (remains && !advancedAction) await input.press('Escape');
    const observation = { sequence: stage.sequence, title: stage.title, endpoint, verifiedNativeWorkbench: true,
      phase: stage.phase, actualQuery, rows, selectedRow, selectedPrefixFound, remainsAfterAccept: remains, advancedAction,
      targets: targets.filter(target => target.title === stage.title).map(({ id, title, url }) => ({ id, title, url })) };
    rendererObservations.push(observation);
    await writeFile(resolve(directory, `ack-${stage.sequence}.json`), JSON.stringify(observation));
    handled = stage.sequence;
  }
  if (!exited) throw Error('Isolated host exceeded 180-second limit');
  try { report = { ...report, ...JSON.parse(await readFile(resolve(directory, 'native-result.json'), 'utf8')) }; }
  catch { throw Error('Native host produced no result'); }
  Object.assign(report, { revision, source, executable, exitCode: child.exitCode, clipboardInstrumentationSites: clipboardSites,
    originalBundleSha256: hash(original), rendererObservations,
    sourceSha256: hash(await readFile(resolve(source, 'extensions/vscode/src/extension.ts'))),
    adapterSha256: hash(await readFile(resolve(source, 'extensions/vscode/src/adapter.ts'))),
    fixtureSha256: hash(await readFile(new URL('./fixture.mjs', import.meta.url))),
    scenariosSha256: hash(Buffer.from(JSON.stringify(cases))), probeSha256: hash(await readFile(new URL('./probe.cjs', import.meta.url))) });
  report.passed = (report.cases ?? []).filter(result => result.pass).length; report.total = report.cases?.length ?? 0;
} catch (error) { report.infrastructureError = String(error.stack || error); }
finally {
  // Only this directly spawned native process owns this temporary profile.
  if (child && !exited) { child.kill('SIGTERM'); await pause(300); }
  if (browser && verified) await browser.close().catch(() => {});
  report.nativeLogs = logs; report.profileRemoved = true;
  await rm(directory, { recursive: true, force: true });
  await writeFile(output, JSON.stringify(report, null, 2));
}
console.log(JSON.stringify({ output, completed: report.completed, passed: report.passed, total: report.total, infrastructureError: report.infrastructureError }, null, 2));
