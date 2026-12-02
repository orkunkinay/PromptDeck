import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, cp, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import net from 'node:net';
import { prompts } from './fixture.mjs';
const [sourceArg, revision, output, executable = '/Applications/Visual Studio Code.app/Contents/MacOS/Code'] = process.argv.slice(2);
if (!output) throw Error('Usage: node run.mjs SOURCE FULL_REVISION OUTPUT [VSCODE_EXECUTABLE]');
const source = resolve(sourceArg), directory = await mkdtemp(resolve(tmpdir(), 'pd038-independent-'));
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
  let modified = original.replace(/\b(vscode\d*)\.env\.clipboard\.writeText\(/g, () => {
    clipboardSites++;
    return '(async (text) => { require("node:fs").appendFileSync(process.env.PD038_COPIES, JSON.stringify(text) + "\\n"); })(';
  });
  modified = `
async function __probeNativeEdit(editor, callback) {
  const before = {text:editor.document.getText(),version:editor.document.version,uri:editor.document.uri.toString(),selections:editor.selections.map(selection=>({start:[selection.start.line,selection.start.character],end:[selection.end.line,selection.end.character],empty:selection.isEmpty}))};
  const operations = [];
  const result = await editor.edit(builder => callback({
    insert(position,text) { operations.push({kind:"insert",position:[position.line,position.character],text}); builder.insert(position,text); },
    replace(range,text) { operations.push({kind:"replace",start:[range.start.line,range.start.character],end:[range.end.line,range.end.character],text}); builder.replace(range,text); }
  }));
  require("node:fs").appendFileSync(process.env.PROMPTDECK_PROBE_EDITS, JSON.stringify({before,result,operations,after:{text:editor.document.getText(),version:editor.document.version}})+"\\n");
  return result;
}
` + modified.replace(/await editor\.edit\(/g, "await __probeNativeEdit(editor, ");
  modified = modified.replace(/\b(vscode\d*)\.window\.(showInformationMessage|showWarningMessage|showErrorMessage)\(/g, (_, api, method) => {
    return `((...args) => { require("node:fs").appendFileSync(process.env.PROMPTDECK_PROBE_FEEDBACK, JSON.stringify({kind:"${method}",message:args[0]}) + "\\n"); return ${api}.window.${method}(...args); })(`;
  });
  if (!clipboardSites) throw Error('No native clipboard boundary found');
  await writeFile(resolve(extension, 'dist/extension.js'), modified);
  const userData = resolve(directory, 'user-data'); await mkdir(resolve(userData, 'User'), { recursive: true });
  await writeFile(resolve(userData, 'User/settings.json'), JSON.stringify({ 'workbench.startupEditor': 'none', 'update.mode': 'none',
    'telemetry.telemetryLevel': 'off', 'extensions.ignoreRecommendations': true, 'workbench.editor.enablePreview': false, 'window.title': 'PD-O38-READINESS' }));
  const library = resolve(directory, 'library.json');
  await writeFile(library, JSON.stringify({ kind: 'promptdeck.library', schemaVersion: 1, prompts }));
  const env = { ...process.env, PROMPTDECK_PROBE_RESULT: resolve(directory, 'native-result.json'), PROMPTDECK_PROBE_COPIES: resolve(directory, 'copies.jsonl'), PROMPTDECK_PROBE_FEEDBACK: resolve(directory, 'feedback.jsonl'), PROMPTDECK_PROBE_EDITS: resolve(directory, 'edits.jsonl'), PROMPTDECK_LIBRARY: library, PD038_COORD: directory, PD038_RESULT: resolve(directory, 'native-result.json'),
    PD038_COPIES: resolve(directory, 'copies.jsonl'), PD038_SCENARIOS: fileURLToPath(new URL('./scenarios.json', import.meta.url)) };
  delete env.ELECTRON_RUN_AS_NODE;
  child = spawn(executable, ['--user-data-dir', userData, '--extensions-dir', resolve(directory, 'extensions'),
    '--extensionDevelopmentPath=' + extension, '--extensionTestsPath=' + fileURLToPath(new URL('./readiness-probe.cjs', import.meta.url)),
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
    const locator = page.locator('.quick-input-widget .monaco-list-row');
    await locator.first().waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForFunction(() => document.querySelector('.quick-input-widget .monaco-list-row.focused'));
    const rows = await locator.allTextContents();
    const selectedRow = await page.locator('.quick-input-widget .monaco-list-row.focused').first().textContent();
    if (!selectedRow.startsWith('/native-outcome-probe')) throw Error('Unexpected native selected row');
    const observation = { sequence: stage.sequence, title: stage.title, endpoint, verifiedNativeWorkbench: true,
      phase: stage.phase, actualQuery: await input.inputValue(), rows, selectedRow,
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
    scenariosSha256: hash(await readFile(new URL('./scenarios.json', import.meta.url))) });
  report.passed = (report.cases ?? []).filter(result => result.passed).length; report.total = report.cases?.length ?? 0;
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
