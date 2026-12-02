import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, access, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT_JSON');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const binary = resolve(source, 'bin/promptdeck.mjs'), editor = resolve(here, 'editor.cjs');
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-cli-editor-stale-'));
const results = [];
const quote = text => "'" + text.replaceAll("'", "'\\''") + "'";
const exists = async name => { try { await access(name); return true; } catch { return false; } };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
let running;
try {
  for (const mode of ['normal', 'concurrent-save', 'concurrent-cancel']) {
    const folder = resolve(temporary, mode); await mkdir(folder);
    const library = resolve(folder, 'library.json');
    const env = { ...process.env, PROMPTDECK_LIBRARY: library, EDITOR: quote(process.execPath) + ' ' + quote(editor), VISUAL: '', PD_DISCOVERY_CONTROL: folder, PD_DISCOVERY_MODE: mode === 'concurrent-cancel' ? 'cancel' : 'save' };
    const cli = (...args) => {
      const r = spawnSync(process.execPath, [binary, ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 });
      if (r.error) throw r.error;
      return { args, status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr };
    };
    const setup = cli('add', '/editor-shared', '--title', 'Original title', '--content', 'Original body\n');
    if (setup.status !== 0) throw Error(setup.stderr);
    const beforeBytes = await readFile(library, 'utf8'), before = JSON.parse(beforeBytes);
    let stdout = '', stderr = '';
    running = spawn(process.execPath, [binary, 'edit', '/editor-shared', '--edit'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    running.stdout.on('data', chunk => { stdout += chunk; }); running.stderr.on('data', chunk => { stderr += chunk; });
    const exit = new Promise((done, reject) => { running.once('error', reject); running.once('close', (status, signal) => done({ status, signal, stdout, stderr })); });
    const deadline = Date.now() + 10000;
    while (!await exists(resolve(folder, 'opened.json'))) {
      if (Date.now() > deadline) throw Error('Controlled editor did not open');
      await new Promise(done => setTimeout(done, 20));
    }
    const opened = JSON.parse(await readFile(resolve(folder, 'opened.json'), 'utf8'));
    let competing;
    if (mode.startsWith('concurrent')) competing = cli('edit', '/editor-shared', '--title', 'Completed remote title', '--content', 'Completed remote body\n', '--alias', '/remote-alias');
    const beforeReleaseBytes = await readFile(library, 'utf8'), beforeRelease = JSON.parse(beforeReleaseBytes);
    await writeFile(resolve(folder, 'release'), 'release once\n');
    const receipt = await exit; running = null;
    const editorOutcome = JSON.parse(await readFile(resolve(folder, 'editor-outcome.json'), 'utf8'));
    const afterBytes = await readFile(library, 'utf8'), after = JSON.parse(afterBytes);
    const current = after.prompts.find(p => p.command === '/editor-shared');
    const previous = beforeRelease.prompts.find(p => p.command === '/editor-shared');
    const record = {
      mode, setup, opened, competing, before, beforeRelease, after, receipt, editorOutcome,
      afterPrint: cli('print', '/editor-shared', '--exact'),
      tempDraftExistsAfterCLI: await exists(opened.filename), tempDirectoryExistsAfterCLI: await exists(dirname(opened.filename)),
      observations: { competingCompletedBeforeRelease: competing ? competing.status === 0 : null, libraryExactAfterCancel: mode === 'concurrent-cancel' ? isDeepStrictEqual(beforeRelease, after) : null, savedBody: current.body, defaultVersionId: current.defaultVersionId, versions: current.versions.map(v => ({ id: v.id, content: v.content })), remoteBodyRetainedInHistory: mode.startsWith('concurrent') ? current.versions.some(v => v.content === 'Completed remote body\n') : null, savedTitle: current.title, savedAliases: current.aliases, previousVersionCount: previous.versions.length, afterVersionCount: current.versions.length, exactBytesAfterCancel: mode === 'concurrent-cancel' ? beforeReleaseBytes === afterBytes : null }
    };
    results.push(record);
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  const report = { evidenceType: 'synthetic actual packaged CLI with controlled non-GUI EDITOR', revision, source, node: process.version, binarySha256: hash(await readFile(binary)), runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))), editorSha256: hash(await readFile(editor)), editorBoundary: 'explicit child EDITOR set to this controlled Node script; stdin ignored; no user editor or GUI launched', results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(results.map(r => ({ mode: r.mode, receipt: r.receipt, observations: r.observations, tempDraftExistsAfterCLI: r.tempDraftExistsAfterCLI }))));
} finally { if (running) running.kill('SIGTERM'); await rm(temporary, { recursive: true, force: true }); }
