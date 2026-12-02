import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, readdir, stat, rm, access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT_JSON');
const source = resolve(sourceArg), bundle = join(source, 'bin/promptdeck.mjs');
const temporary = await mkdtemp(join(tmpdir(), 'pd-stdin-independent-'));
const children = new Set(), results = [], receipts = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pause = ms => new Promise(done => setTimeout(done, ms));
const exists = path => access(path).then(() => true, () => false);
async function tree(directory, prefix = '') {
  const entries = (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name)), rows = [];
  for (const entry of entries) {
    const file = join(directory, entry.name), path = join(prefix, entry.name);
    rows.push({ path, directory: entry.isDirectory(), ...(entry.isFile() ? { bytes: (await stat(file)).size, sha256: hash(await readFile(file)) } : {}) });
    if (entry.isDirectory()) rows.push(...await tree(file, path));
  }
  return rows;
}
function childProcess(executable, argv, hold = false, input, timeout = 15000) {
  const child = spawn(executable, argv, { cwd: temporary, env: { ...process.env, PROMPTDECK_HOME: join(temporary, 'unused-home') }, stdio: ['pipe', 'pipe', 'pipe'] });
  children.add(child); const stdout = [], stderr = [], stdinErrors = []; let eofSent = false, timedOut = false, closed = false;
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeout);
  child.stdout.on('data', b => stdout.push(b)); child.stderr.on('data', b => stderr.push(b)); child.stdin.on('error', e => stdinErrors.push(e.code || String(e)));
  const end = value => { eofSent = true; child.stdin.end(value); };
  if (!hold) end(input);
  const done = new Promise((resolveReceipt, reject) => {
    child.once('error', reject);
    child.once('close', (status, signal) => { closed = true; clearTimeout(timer); children.delete(child); const r = { executable, argv, status, signal, timedOut, eofSentBeforeExit: eofSent, stdout: Buffer.concat(stdout).toString('utf8'), stdoutHex: Buffer.concat(stdout).toString('hex'), stderr: Buffer.concat(stderr).toString('utf8'), stdinErrors }; receipts.push(r); resolveReceipt(r); });
  });
  return { child, done, end, isClosed: () => closed, currentStdout: () => Buffer.concat(stdout).toString('utf8') };
}
const cli = (library, args, input) => childProcess(process.execPath, [bundle, ...args, '--library', library], false, input).done;
const heldCli = (library, args) => childProcess(process.execPath, [bundle, ...args, '--library', library], true, undefined, 2000);
const noBodyLeak = r => !r.stdout.includes('INDEPENDENT-STREAM-BODY') && !r.stderr.includes('INDEPENDENT-STREAM-BODY');
try {
  const receiver = childProcess(process.execPath, ['-e', 'process.stdout.write("READY\\n");const b=require("node:fs").readFileSync(0);process.stdout.write(b)'], true);
  for (let i = 0; i < 100 && !receiver.currentStdout().includes('READY\n'); i++) await pause(10);
  await pause(100); const waitedOpen = !receiver.isClosed(); receiver.end('PIPE-PREFLIGHT'); const receiverReceipt = await receiver.done;
  const preflight = { waitedOpen, receipt: receiverReceipt, passed: waitedOpen && receiverReceipt.status === 0 && receiverReceipt.stdout === 'READY\nPIPE-PREFLIGHT' };
  if (!preflight.passed) throw Error('Real open-pipe preflight failed');
  const fileLibrary = join(temporary, 'file-source.json'), streamLibrary = join(temporary, 'stream-source.json');
  const fileBody = 'LITERAL-HYPHEN-FILE-BODY α\r\n', streamBody = 'INDEPENDENT-STREAM-BODY Ω\r\nno final newline';
  const fileAdd = await cli(fileLibrary, ['add', '/file-source', '--title', 'File source', '--alias', 'file-route'], fileBody);
  const streamAdd = await cli(streamLibrary, ['add', '/stream-source', '--title', 'Stream source', '--alias', 'stream-route'], streamBody);
  const fileExport = await cli(fileLibrary, ['export', '-']), streamExport = await cli(streamLibrary, ['export', '-']);
  if ([fileAdd, streamAdd, fileExport, streamExport].some(r => r.status !== 0)) throw Error('Synthetic backup setup failed');
  const fileBackup = Buffer.from(fileExport.stdoutHex, 'hex'), streamBackup = Buffer.from(streamExport.stdoutHex, 'hex');
  const hyphenPath = join(temporary, '-'); await writeFile(hyphenPath, fileBackup);
  const fileSourceBytes = await readFile(fileLibrary), streamSourceBytes = await readFile(streamLibrary), streamPayload = JSON.parse(streamBackup);
  const existing = join(temporary, 'existing.json'); await writeFile(existing, streamSourceBytes);
  const beforeConflict = await tree(temporary), heldConflict = heldCli(existing, ['import', './-', '--stdin', '--mode', 'replace']), conflictReceipt = await heldConflict.done, afterConflict = await tree(temporary);
  const conflictChecks = { rejectedBeforeEof: conflictReceipt.status !== 0 && !conflictReceipt.timedOut && !conflictReceipt.eofSentBeforeExit && conflictReceipt.signal === null, usefulInputError: /stdin|input|file/i.test(conflictReceipt.stderr), exactTree: equal(beforeConflict, afterConflict), exactActiveBytes: streamSourceBytes.equals(await readFile(existing)), noBodyLeak: noBodyLeak(conflictReceipt) };
  results.push({ id: 'filename-and-stdin-reject-before-eof', receipt: conflictReceipt, before: beforeConflict, after: afterConflict, checks: conflictChecks, passed: Object.values(conflictChecks).every(Boolean) });
  const missing = join(temporary, 'missing-mode-parent', 'library.json'), beforeMode = await tree(temporary), heldMode = heldCli(missing, ['import', '--stdin', '--mode', 'unrecognized-mode']), modeReceipt = await heldMode.done, afterMode = await tree(temporary);
  const modeChecks = { rejectedBeforeEof: modeReceipt.status !== 0 && !modeReceipt.timedOut && !modeReceipt.eofSentBeforeExit && modeReceipt.signal === null, modeError: /unknown import mode/i.test(modeReceipt.stderr), exactTree: equal(beforeMode, afterMode), noTargetOrParent: !(await exists(join(temporary, 'missing-mode-parent'))) };
  results.push({ id: 'invalid-mode-reject-before-eof', receipt: modeReceipt, before: beforeMode, after: afterMode, checks: modeChecks, passed: Object.values(modeChecks).every(Boolean) });
  const explicitTarget = join(temporary, 'explicit-stream.json'), explicitImport = await cli(explicitTarget, ['import', '--stdin', '--mode', 'replace'], streamBackup);
  let explicitReuse = null, explicitState = null;
  if (explicitImport.status === 0) { explicitReuse = await cli(explicitTarget, ['print', '/stream-route', '--exact']); explicitState = JSON.parse(await readFile(explicitTarget, 'utf8')); }
  const fileRoutes = [];
  for (const [index, file] of ['-', './-'].entries()) {
    const target = join(temporary, 'literal-' + index + '.json'), imported = await cli(target, ['import', file, '--mode', 'replace'], streamBackup), reused = imported.status === 0 ? await cli(target, ['print', '/file-route', '--exact']) : null;
    fileRoutes.push({ file, imported, reused, passed: imported.status === 0 && reused?.status === 0 && reused.stdoutHex === Buffer.from(fileBody).toString('hex') });
  }
  const sourceChecks = { explicitStreamSuccess: explicitImport.status === 0, exactStreamReuse: explicitReuse?.status === 0 && explicitReuse.stdoutHex === Buffer.from(streamBody).toString('hex'), explicitStreamRows: Boolean(explicitState?.prompts.some(p => p.command === '/stream-source') && !explicitState?.prompts.some(p => p.command === '/file-source')), ordinaryHyphenRoutes: fileRoutes.every(r => r.passed), originalBackupUnchanged: fileBackup.equals(await readFile(hyphenPath)), bothSourcesExact: fileSourceBytes.equals(await readFile(fileLibrary)) && streamSourceBytes.equals(await readFile(streamLibrary)) };
  results.push({ id: 'explicit-stdin-and-literal-hyphen-source-selection', explicitImport, explicitReuse, explicitState, fileRoutes, checks: sourceChecks, passed: Object.values(sourceChecks).every(Boolean) });
  const invalidInput = Buffer.from(JSON.stringify({ kind: 'promptdeck.backup', schemaVersion: 1, appVersion: '0.1.0', exportedAt: '2026-01-01T00:00:00Z', data: { prompts: 'invalid shape', settings: null }, extraBody: 'INDEPENDENT-STREAM-BODY must stay private' }));
  await writeFile(existing, streamSourceBytes);
  const beforeInvalid = await tree(temporary), invalidReceipt = await cli(existing, ['import', '--stdin', '--mode', 'merge-safe'], invalidInput), afterInvalid = await tree(temporary);
  const invalidChecks = { rejectedSchema: invalidReceipt.status !== 0 && /backup|prompts|data|invalid|schema/i.test(invalidReceipt.stderr), exactTree: equal(beforeInvalid, afterInvalid), exactActiveBytes: streamSourceBytes.equals(await readFile(existing)), noBodyLeak: noBodyLeak(invalidReceipt) };
  results.push({ id: 'invalid-schema-preserves-existing-library', receipt: invalidReceipt, before: beforeInvalid, after: afterInvalid, checks: invalidChecks, passed: Object.values(invalidChecks).every(Boolean) });
  await writeFile(existing, streamSourceBytes);
  const beforePreview = await tree(temporary), preview = await cli(existing, ['import', '--stdin', '--dry-run', '--json', '--mode', 'merge-safe'], streamBackup), afterPreview = await tree(temporary);
  let summary; try { summary = JSON.parse(preview.stdout); } catch { summary = null; }
  const previewChecks = { previewSucceeded: preview.status === 0, exactCounts: summary?.promptCount === streamPayload.data.prompts.length && summary?.unchangedPromptCount === streamPayload.data.prompts.length && summary?.newPromptCount === 0 && summary?.conflictCount === 0, exactTree: equal(beforePreview, afterPreview), exactActiveBytes: streamSourceBytes.equals(await readFile(existing)), noBodyLeak: noBodyLeak(preview) };
  results.push({ id: 'existing-stdin-merge-preview-read-only', receipt: preview, summary, before: beforePreview, after: afterPreview, checks: previewChecks, passed: Object.values(previewChecks).every(Boolean) });
  const artifacts = await Promise.all(['bin/promptdeck.mjs', 'src/cli/run.ts', 'src/cli/args.ts'].map(async path => ({ path, sha256: hash(await readFile(join(source, path))), ...(path.startsWith('src/') ? { trackedSourceExact: (await readFile(join(source, path))).equals(execFileSync('git', ['show', revision + ':' + path])) } : {}) })));
  const report = { revision, source, node: process.version, evidenceType: 'synthetic actual packaged CLI independent stdin source and held-pipe errors', runnerSha256: hash(await readFile(new URL(import.meta.url))), scenarioSha256: hash(await readFile(new URL('./scenarios.json', import.meta.url))), artifacts, preflight, fixture: { fileBodyHex: Buffer.from(fileBody).toString('hex'), streamBodyHex: Buffer.from(streamBody).toString('hex'), fileBackupSha256: hash(fileBackup), streamBackupSha256: hash(streamBackup) }, receipts, passed: results.filter(r => r.passed).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { for (const child of children) child.kill('SIGKILL'); await rm(temporary, { recursive: true, force: true }); }
