import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, access, stat, unlink, rm } from 'node:fs/promises';
import { resolve, dirname, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { build } from 'esbuild';
const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT_JSON');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const scenarioBytes = await readFile(resolve(here, 'scenarios.json'));
const scenarios = JSON.parse(scenarioBytes), results = [];
const binary = resolve(source, 'bin/promptdeck.mjs'), editor = resolve(here, 'editor.cjs');
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-cli-editor-v1-'));
const quote = text => "'" + text.replaceAll("'", "'\\''") + "'";
const exists = async name => { try { await access(name); return true; } catch { return false; } };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const readLibrary = async path => await exists(path) ? { exists: true, bytes: await readFile(path, 'utf8'), value: JSON.parse(await readFile(path, 'utf8')) } : { exists: false };
const coreAdapter = resolve(temporary, 'usage-adapter.mjs');
await build({ stdin: { contents: 'import { PromptLibrary } from "./src/core/index.ts"; const library = new PromptLibrary({path:process.argv[2]}); const before=library.resolve("/editor-owned").prompt; library.recordUsage(before.id); process.stdout.write(JSON.stringify(library.resolve("/editor-owned").prompt));', resolveDir: source, sourcefile: 'usage-adapter.mjs' }, bundle: true, platform: 'node', format: 'esm', outfile: coreAdapter, logLevel: 'silent' });
let running;
const retainedPaths = [];
try {
  for (const scenario of scenarios) {
    const folder = resolve(temporary, scenario.id); await mkdir(folder);
    const library = resolve(folder, 'library.json');
    const environment = control => ({ ...process.env, PROMPTDECK_LIBRARY: library, EDITOR: quote(process.execPath) + ' ' + quote(editor), VISUAL: '', PD_EDITOR_CONTROL: control, PD_EDITOR_MODE: scenario.editorMode || 'save' });
    const env = environment(folder);
    const cli = (...args) => {
      const r = spawnSync(process.execPath, [binary, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 });
      if (r.error) throw r.error;
      return { args, status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr };
    };
    const setup = [];
    if (!scenario.firstUse) {
      setup.push(cli('add', '/editor-owned', '--title', 'Original title', '--content', 'ORIGINAL-BODY\n'));
      setup.push(cli('add', '/editor-other', '--title', 'Other title', '--content', 'OTHER-BODY\n'));
      if (setup.some(r => r.status !== 0)) throw Error('CLI fixture failed');
    }
    const before = await readLibrary(library);
    async function edit(control, args, mode, mutate) {
      await mkdir(control, { recursive: true });
      const childEnv = { ...environment(control), PD_EDITOR_MODE: mode };
      let stdout = '', stderr = '';
      running = spawn(process.execPath, [binary, ...args], { env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
      running.stdout.on('data', chunk => { stdout += chunk; }); running.stderr.on('data', chunk => { stderr += chunk; });
      const exited = new Promise((done, reject) => { running.once('error', reject); running.once('close', (status, signal) => done({ status, signal, stdout, stderr })); });
      const deadline = Date.now() + 10000;
      while (!await exists(resolve(control, 'opened.json'))) {
        if (Date.now() > deadline) throw Error('Controlled editor did not open');
        await new Promise(done => setTimeout(done, 20));
      }
      const opened = JSON.parse(await readFile(resolve(control, 'opened.json'), 'utf8'));
      const mutation = mutate ? await mutate() : [];
      const beforeRelease = await readLibrary(library);
      await writeFile(resolve(control, 'release'), 'release once\n');
      const receipt = await exited; running = null;
      const outcome = JSON.parse(await readFile(resolve(control, 'outcome.json'), 'utf8'));
      const openings = (await readFile(resolve(control, 'openings.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line));
      return { opened, mutation, beforeRelease, receipt, outcome, openings };
    }
    const args = scenario.add ? ['add', '/editor-added', '--edit'] : ['edit', '/editor-owned', '--edit', ...(scenario.newVersion ? ['--new-version'] : [])];
    const operation = await edit(folder, args, scenario.editorMode || 'save', async () => {
      if (scenario.mutation === 'major' || scenario.mutation === 'minor') return [cli('edit', '/editor-owned', '--title', 'Completed current title', '--content', 'CURRENT-COMPLETED-BODY\n', '--alias', '/current-alias', ...(scenario.mutation === 'minor' ? ['--minor'] : []))];
      if (scenario.mutation === 'remove') return [cli('rm', '/editor-owned', '--yes')];
      if (scenario.mutation === 'replace') return [cli('rm', '/editor-owned', '--yes'), cli('add', '/editor-owned', '--title', 'Replacement title', '--content', 'REPLACEMENT-BODY\n')];
      if (scenario.mutation === 'missing') { await unlink(library); return [{ kind: 'synthetic filesystem removal', path: library }]; }
      if (scenario.mutation === 'unrelated') return [cli('edit', '/editor-other', '--title', 'Other completed title', '--content', 'OTHER-COMPLETED-BODY\n')];
      if (scenario.mutation === 'usage') {
        const r = spawnSync(process.execPath, [coreAdapter, library], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 });
        return [{ kind: 'actual core.recordUsage with clipboard untouched', status: r.status, stdout: r.stdout, stderr: r.stderr }];
      }
      return [];
    });
    const after = await readLibrary(library);
    const current = after.value?.prompts.find(p => p.command === (scenario.add ? '/editor-added' : '/editor-owned'));
    const checks = { oneEditorInvocation: operation.openings.length === 1, noDraftTextInStderr: !operation.receipt.stderr.includes('LOCAL-DRAFT-EXACT'), mutationCompleted: operation.mutation.every(receipt => receipt.status === undefined || receipt.status === 0) };
    const recoveryCandidates = [...new Set([operation.opened.filename, ...(operation.receipt.stderr.match(/\/[^\s"'`]+/g) || []).map(path => path.replace(/[.,;:]$/, ''))])];
    const recovery = [];
    for (const path of recoveryCandidates) {
      if (!isAbsolute(path) || !await exists(path)) continue;
      const metadata = await stat(path);
      if (!metadata.isFile()) continue;
      const text = await readFile(path, 'utf8');
      if (text !== operation.outcome.edited) continue;
      const directory = await stat(dirname(path));
      recovery.push({ path, advertised: operation.receipt.stderr.includes(path), exact: true, fileMode: metadata.mode & 0o777, directoryMode: directory.mode & 0o777, privateDirectory: (directory.mode & 0o077) === 0, text });
      retainedPaths.push(path);
    }
    if (scenario.conflict) {
      checks.nonzeroConflict = operation.receipt.status !== 0;
      checks.actionableConflict = /changed|conflict|stale|removed|deleted|missing|no longer|not found/i.test(operation.receipt.stderr);
      checks.libraryExact = operation.beforeRelease.exists === after.exists && (!after.exists || operation.beforeRelease.bytes === after.bytes);
      checks.oneAdvertisedPrivateDraft = recovery.length === 1 && recovery[0].advertised && recovery[0].privateDirectory;
      checks.exactEditorDraft = recovery.length === 1 && recovery[0].text === operation.outcome.edited;
      if (scenario.freshRetry && after.exists) {
        const retryFolder = resolve(folder, 'explicit-fresh');
        const retry = await edit(retryFolder, ['edit', '/editor-owned', '--edit'], 'fresh');
        const retryLibrary = await readLibrary(library);
        const retryCurrent = retryLibrary.value.prompts.find(p => p.command === '/editor-owned');
        checks.explicitFreshEditWorks = retry.receipt.status === 0 && retryCurrent.body === 'FRESH-EXPLICIT-BODY\n' && retry.openings.length === 1;
        operation.explicitFreshRetry = { ...retry, after: retryLibrary };
      }
    } else if (scenario.editorMode === 'cancel' || scenario.editorMode === 'unchanged') {
      checks.expectedExit = scenario.editorMode === 'cancel' ? operation.receipt.status !== 0 : operation.receipt.status === 0;
      checks.libraryExact = operation.beforeRelease.exists === after.exists && operation.beforeRelease.bytes === after.bytes;
      checks.cleanup = !await exists(operation.opened.filename) && !await exists(dirname(operation.opened.filename));
    } else {
      checks.success = operation.receipt.status === 0;
      checks.exactSavedBody = current?.body === operation.outcome.body && current?.title === operation.outcome.title;
      checks.versionShape = current?.versions.length === (scenario.newVersion ? 2 : 1);
      checks.cleanup = !await exists(operation.opened.filename) && !await exists(dirname(operation.opened.filename)) && recovery.length === 0;
      if (scenario.mutation === 'unrelated') checks.otherRecordExact = isDeepStrictEqual(operation.beforeRelease.value.prompts.find(p => p.command === '/editor-other'), after.value.prompts.find(p => p.command === '/editor-other'));
      if (scenario.mutation === 'usage') checks.usageRetained = current.usageCount === operation.beforeRelease.value.prompts.find(p => p.command === '/editor-owned').usageCount && current.usageCount > before.value.prompts.find(p => p.command === '/editor-owned').usageCount;
      if (scenario.firstUse) checks.firstUseCreated = !before.exists && after.exists;
    }
    if (after.exists && operation.beforeRelease.exists) checks.settingsExact = isDeepStrictEqual(operation.beforeRelease.value.settings, after.value.settings);
    const record = { id: scenario.id, syntheticOrdering: 'actual editor opened before mutation; second child completed before exactly one release', setup, before, operation, after, recovery, checks, pass: Object.values(checks).every(Boolean) };
    results.push(record);
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  const report = { evidenceType: 'synthetic actual packaged CLI and explicitly assigned non-GUI EDITOR', revision, source, node: process.version, binarySha256: hash(await readFile(binary)), runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))), editorSha256: hash(await readFile(editor)), scenarioSha256: hash(scenarioBytes), usageAdapterSha256: hash(await readFile(coreAdapter)), usageBoundary: 'bundled shipped core.recordUsage only; clipboard untouched', passed: results.filter(r => r.pass).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(r => ({ id: r.id, checks: r.checks })) }));
} finally {
  if (running) running.kill('SIGTERM');
  for (const path of retainedPaths) await rm(dirname(path), { recursive: true, force: true });
  await rm(temporary, { recursive: true, force: true });
}
