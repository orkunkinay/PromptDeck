import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, cp, copyFile, readFile, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const [sourceArg, revision, output, executable = '/Applications/Visual Studio Code.app/Contents/MacOS/Code'] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT [VSCODE_EXECUTABLE]');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const scenarios = JSON.parse(await readFile(resolve(here, 'scenarios.json')));
const temporary = await mkdtemp(resolve(tmpdir(), 'pd040-independent-'));
const children = new Set(), results = [];
const diagnostics = [];
let currentDirectory;
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
async function within(promise, label, milliseconds = 30000) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timed out ' + label)), milliseconds); })]); }
  finally { clearTimeout(timer); }
}
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function start(command, args, env) {
  const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  let stdout = '', stderr = '';
  child.stdout.on('data', data => { stdout += data; });
  child.stderr.on('data', data => { stderr += data; });
  const completion = new Promise((done, reject) => {
    child.on('error', reject);
    child.on('close', (status, signal) => { children.delete(child); const receipt = { status, signal, stdout, stderr }; diagnostics.push({ command, args, receipt }); done(receipt); });
  });
  return { child, completion };
}
async function waitFor(file, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (true) {
    try { await access(file); return JSON.parse(await readFile(file, 'utf8')); } catch (error) {
      if (Date.now() > deadline) throw Error('Coordination timed out for ' + file + ': ' + error.message);
      await pause(20);
    }
  }
}
const bundle = resolve(source, 'bin/promptdeck.mjs');
let report;
try {
  for (const scenario of scenarios) {
    const directory = resolve(temporary, scenario.id); currentDirectory = directory; await mkdir(directory);
    const library = resolve(directory, 'library.json'), marker = resolve(directory, 'cli-owner');
    const env = { ...process.env, PROMPTDECK_LIBRARY: library, PD040_DIRECTORY: directory, PD040_FEEDBACK: resolve(directory, 'feedback.jsonl'), PD040_COPIES: resolve(directory, 'copies.jsonl') };
    delete env.ELECTRON_RUN_AS_NODE;
    const cli = (args, held = false) => start(process.execPath, [...(held ? ['--require', resolve(here, 'hold-rename.cjs')] : []), bundle, ...args, '--library', library], held ? { ...env, PD040_LIBRARY: library, PD040_MARKER: marker } : env);
    const seed = await cli(['add', '/mixed-beta', '--content', 'B-BASE exact\n']).completion;
    if (seed.status !== 0) throw Error('Synthetic B initialization failed');
    const initialBytes = await readFile(library);
    const extension = resolve(directory, 'extension'); await mkdir(extension);
    await cp(resolve(source, 'extensions/vscode/dist'), resolve(extension, 'dist'), { recursive: true });
    await copyFile(resolve(source, 'extensions/vscode/package.json'), resolve(extension, 'package.json'));
    const original = await readFile(resolve(extension, 'dist/extension.js'), 'utf8');
    let feedbackSites = 0, clipboardSites = 0;
    let instrumented = original.replace(/\b(vscode\d*)\.window\.(showInformationMessage|showWarningMessage|showErrorMessage)\(/g, (_, api, method) => {
      feedbackSites++;
      return `((...args) => { require("node:fs").appendFileSync(process.env.PD040_FEEDBACK, JSON.stringify({ kind: "${method}", message: args[0] }) + "\\n"); return ${api}.window.${method}(...args); })(`;
    });
    instrumented = instrumented.replace(/\b(vscode\d*)\.env\.clipboard\.writeText\(/g, () => {
      clipboardSites++;
      return '(async (text) => { require("node:fs").appendFileSync(process.env.PD040_COPIES, JSON.stringify(text) + "\\n"); })(';
    });
    if (!feedbackSites || !clipboardSites) throw Error('Native observer boundary missing');
    await writeFile(resolve(extension, 'dist/extension.js'), instrumented);
    const userData = resolve(directory, 'user-data'); await mkdir(resolve(userData, 'User'), { recursive: true });
    await writeFile(resolve(userData, 'User/settings.json'), JSON.stringify({ 'workbench.startupEditor': 'none', 'update.mode': 'none', 'telemetry.telemetryLevel': 'off', 'extensions.ignoreRecommendations': true, 'workbench.editor.enablePreview': false }));
    const host = start(executable, ['--user-data-dir', userData, '--extensions-dir', resolve(directory, 'extensions'), '--extensionDevelopmentPath=' + extension, '--extensionTestsPath=' + resolve(here, 'probe.cjs'), '--skip-welcome', '--skip-release-notes', '--disable-updates', '--new-window'], env);
    const nativeReady = await waitFor(resolve(directory, 'native-ready.json'));
    const owner = cli(['add', '/mixed-alpha', '--content', 'A-ADD exact\n'], true);
    const pending = await waitFor(marker + '.ready.json');
    owner.child.kill('SIGSTOP');
    await writeFile(resolve(directory, 'save-first.json'), JSON.stringify({ explicitSave: true }));
    const first = await waitFor(resolve(directory, 'save-first-result.json'));
    const afterFirstBytes = await readFile(library);
    if (scenario.ownerEnd === 'commit') {
      owner.child.kill('SIGCONT');
      await writeFile(marker + '.release', 'release once\n');
    } else owner.child.kill('SIGKILL');
    const ownerReceipt = await owner.completion;
    const afterOwnerBytes = await readFile(library);
    await writeFile(resolve(directory, 'after-cli.json'), JSON.stringify({ retry: first.knownBusy, ownerReceipt, explicitDecision: true }));
    const native = await waitFor(resolve(directory, 'native-result.json'));
    const nativeReceipt = await within(host.completion, 'native host exit');
    const finalBytes = await readFile(library), final = JSON.parse(finalBytes);
    const row = command => final.prompts.find(item => item.command === command);
    const a = row('/mixed-alpha'), b = row('/mixed-beta');
    const checks = {
      nativeInitialDirty: nativeReady.dirty === true,
      busyBeforeMutation: first.knownBusy && first.dirty && initialBytes.equals(afterFirstBytes),
      noFalseSaveSuccess: first.noFalseSuccess && first.dirty,
      preservesEditedDraft: first.text === native.final?.text,
      explicitRetrySaves: Boolean(native.retry && !native.final.dirty && native.retry.receipt.resolved),
      exactB: b?.body === 'B-EDIT exact\n' && b.versions.find(version => version.id === b.defaultVersionId)?.content === 'B-EDIT exact\n',
      truthfulOwner: scenario.ownerEnd === 'commit' ? ownerReceipt.status === 0 && a?.body === 'A-ADD exact\n' && a.versions[0]?.content === 'A-ADD exact\n' : ownerReceipt.signal === 'SIGKILL' && !a,
      nativeCompleted: native.completed && nativeReceipt.status === 0
    };
    results.push({ id: scenario.id, checks, pass: Object.values(checks).every(Boolean), seed, nativeReady, pending, initial: JSON.parse(initialBytes), first, afterOwner: JSON.parse(afterOwnerBytes), ownerReceipt, native, nativeReceipt, final, hashes: { initial: hash(initialBytes), afterFirst: hash(afterFirstBytes), final: hash(finalBytes), originalBundle: hash(original) } });
  }
  report = { evidenceType: 'synthetic actual mixed CLI and native provider Save', revision, source, node: process.version, results, passed: results.filter(item => item.pass).length, total: results.length };
} catch (error) { report = { evidenceType: 'synthetic actual mixed CLI and native provider Save', revision, source, incomplete: true, error: String(error.stack || error), results }; }
finally {
  for (const child of children) { child.kill('SIGCONT'); child.kill('SIGTERM'); }
  await pause(200);
  if (currentDirectory) {
    report.earlyNative = {};
    for (const name of ['native-result.json', 'feedback.jsonl', 'native-ready.json', 'save-first-result.json']) {
      try { report.earlyNative[name] = await readFile(resolve(currentDirectory, name), 'utf8'); } catch {}
    }
  }
  report.processDiagnostics = diagnostics;
  await rm(temporary, { recursive: true, force: true });
  report.profileRemoved = true;
  report.scripts = Object.fromEntries(await Promise.all(['run.mjs', 'probe.cjs', 'hold-rename.cjs', 'scenarios.json'].map(async name => [name, hash(await readFile(resolve(here, name)))])));
  report.artifacts = { cli: hash(await readFile(bundle)), coreLibrary: hash(await readFile(resolve(source, 'src/core/library.ts'))), fileStore: hash(await readFile(resolve(source, 'src/core/fileStore.ts'))) };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ output, passed: report.passed, total: report.total, incomplete: report.incomplete, error: report.error }));
