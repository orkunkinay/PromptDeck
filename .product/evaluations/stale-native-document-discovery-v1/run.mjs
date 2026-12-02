import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, cp, copyFile, readFile, writeFile, rm, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const [sourceArg, revision, output, executable = '/Applications/Visual Studio Code.app/Contents/MacOS/Code'] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT [VSCODE_EXECUTABLE]');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const root = await mkdtemp('/tmp/pd043-');
const children = new Set(), results = [], diagnostics = [];
const pause = ms => new Promise(done => setTimeout(done, ms));
const hash = value => createHash('sha256').update(value).digest('hex');
let currentDirectory, report;
function start(command, args, env) {
  const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  let stdout = '', stderr = '';
  child.stdout.on('data', data => { stdout += data; });
  child.stderr.on('data', data => { stderr += data; });
  const completion = new Promise((done, reject) => {
    child.on('error', reject);
    child.on('close', (status, signal) => {
      children.delete(child);
      const receipt = { status, signal, stdout, stderr };
      diagnostics.push({ command, args, receipt });
      done(receipt);
    });
  });
  return { child, completion };
}
async function within(promise, label, ms = 30000) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timed out ' + label)), ms); })]); }
  finally { clearTimeout(timer); }
}
async function waitFor(file) {
  const deadline = Date.now() + 30000;
  while (true) {
    try { await access(file); return JSON.parse(await readFile(file, 'utf8')); }
    catch (error) {
      if (Date.now() > deadline) throw Error('Coordination timeout ' + file + ': ' + error.message);
      await pause(20);
    }
  }
}
try {
  for (const scenario of ['native-positive', 'cli-new-version', 'cli-minor-version']) {
    const directory = resolve(root, scenario); currentDirectory = directory; await mkdir(directory);
    const library = resolve(directory, 'library.json');
    const env = { ...process.env, PROMPTDECK_LIBRARY: library, PD043_DIRECTORY: directory };
    delete env.ELECTRON_RUN_AS_NODE;
    const cli = args => start(process.execPath, [resolve(source, 'bin/promptdeck.mjs'), ...args, '--library', library], env);
    const seed = await cli(['add', '/stale-record', '--content', 'BASE-BODY\n', '--title', 'Base title', '--desc', 'Base description', '--alias', '/base-alias', '--tags', 'base-tag']).completion;
    if (seed.status !== 0) throw Error('Synthetic fixture initialization failed');
    const initial = JSON.parse(await readFile(library, 'utf8'));
    const extension = resolve(directory, 'extension'); await mkdir(extension);
    await cp(resolve(source, 'extensions/vscode/dist'), resolve(extension, 'dist'), { recursive: true });
    await copyFile(resolve(source, 'extensions/vscode/package.json'), resolve(extension, 'package.json'));
    const original = await readFile(resolve(extension, 'dist/extension.js'), 'utf8');
    let feedbackSites = 0, clipboardSites = 0;
    let instrumented = original.replace(/\b(vscode\d*)\.window\.(showInformationMessage|showWarningMessage|showErrorMessage)\(/g, (_, api, method) => {
      feedbackSites++;
      return `((...args) => { require("node:fs").appendFileSync(require("node:path").join(process.env.PD043_DIRECTORY, "feedback.jsonl"), JSON.stringify({ kind: "${method}", message: args[0] }) + "\\n"); return ${api}.window.${method}(...args); })(`;
    });
    instrumented = instrumented.replace(/\b(vscode\d*)\.env\.clipboard\.writeText\(/g, () => {
      clipboardSites++;
      return '(async (text) => { require("node:fs").appendFileSync(require("node:path").join(process.env.PD043_DIRECTORY, "copies.jsonl"), JSON.stringify(text) + "\\n"); throw new Error("Synthetic clipboard boundary blocked"); })(';
    });
    if (!feedbackSites || !clipboardSites) throw Error('Native observer boundary missing');
    await writeFile(resolve(extension, 'dist/extension.js'), instrumented);
    const userData = resolve(directory, 'user-data'); await mkdir(resolve(userData, 'User'), { recursive: true });
    await writeFile(resolve(userData, 'User/settings.json'), JSON.stringify({
      'workbench.startupEditor': 'none', 'update.mode': 'none', 'telemetry.telemetryLevel': 'off',
      'extensions.ignoreRecommendations': true, 'workbench.editor.enablePreview': false,
      'files.autoSave': 'off'
    }));
    const host = start(executable, ['--user-data-dir', userData, '--extensions-dir', resolve(directory, 'extensions'), '--extensionDevelopmentPath=' + extension, '--extensionTestsPath=' + resolve(here, 'probe.cjs'), '--skip-welcome', '--skip-release-notes', '--disable-updates', '--new-window'], env);
    const ready = await waitFor(resolve(directory, 'native-ready.json'));
    let external = { scenario, status: 'no external writer' };
    if (scenario !== 'native-positive') {
      external = await cli(['edit', '/stale-record', '--content', 'CLI-NEW-BODY\n', '--title', 'CLI newer title', '--desc', 'CLI newer description', '--alias', '/cli-alias', '--tags', 'cli-tag', ...(scenario === 'cli-minor-version' ? ['--minor'] : [])]).completion;
      if (external.status !== 0) throw Error('Sequential CLI edit failed');
    }
    const afterCliBytes = await readFile(library), afterCli = JSON.parse(afterCliBytes);
    await writeFile(resolve(directory, 'external-complete.json'), JSON.stringify({ scenario, external, afterCli }));
    const native = await waitFor(resolve(directory, 'native-result.json'));
    const hostReceipt = await within(host.completion, 'native host exit');
    const finalBytes = await readFile(library), final = JSON.parse(finalBytes);
    const record = rows => rows.prompts.find(prompt => prompt.command === '/stale-record');
    const before = record(afterCli), after = record(final);
    const defaultContent = row => row.versions.find(version => version.id === row.defaultVersionId)?.content;
    results.push({
      scenario, seed, initial, ready, external, afterCli, native, hostReceipt, final,
      observations: {
        dirtyBeforeCli: ready.dirty === true,
        exactDraftSurvivesCli: native.beforeSave?.text === ready.text && native.beforeSave?.dirty === true,
        cliDefaultBody: before.body, cliDefaultVersion: before.defaultVersionId, cliDefaultVersionContent: defaultContent(before),
        finalBody: after.body, finalDefaultVersion: after.defaultVersionId, finalDefaultVersionContent: defaultContent(after),
        nativeDraftMarkedClean: native.afterSave?.dirty === false,
        cliBodyStillAnywhere: after.versions.some(version => version.content === 'CLI-NEW-BODY\n'),
        clipboardCalls: native.afterSave?.copies?.length,
        nativeCompleted: native.completed && hostReceipt.status === 0
      },
      hashes: { originalNativeBundle: hash(original), afterCli: hash(afterCliBytes), final: hash(finalBytes) }
    });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  report = { evidenceType: 'synthetic actual sequential same-record CLI and native provider Save discovery', source, revision, node: process.version, results };
} catch (error) {
  report = { evidenceType: 'synthetic actual sequential same-record CLI and native provider Save discovery', source, revision, incomplete: true, error: String(error.stack || error), results };
} finally {
  for (const child of children) child.kill('SIGTERM');
  await pause(200);
  if (currentDirectory) {
    report.lastDiagnostics = {};
    for (const name of ['native-ready.json', 'native-result.json', 'feedback.jsonl', 'copies.jsonl']) {
      try { report.lastDiagnostics[name] = await readFile(resolve(currentDirectory, name), 'utf8'); } catch {}
    }
  }
  report.processDiagnostics = diagnostics;
  await rm(root, { recursive: true, force: true });
  report.profileRemoved = true;
  report.scripts = Object.fromEntries(await Promise.all(['run.mjs', 'probe.cjs'].map(async name => [name, hash(await readFile(resolve(here, name)))])));
  report.artifacts = Object.fromEntries(await Promise.all(['bin/promptdeck.mjs', 'extensions/vscode/dist/extension.js', 'extensions/vscode/src/promptDocumentProvider.ts', 'src/core/library.ts', 'src/core/fileStore.ts'].map(async name => [name, hash(await readFile(resolve(source, name)))])));
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ output, incomplete: report.incomplete, error: report.error, results: report.results.map(({scenario,observations}) => ({scenario,observations})) }, null, 2));
