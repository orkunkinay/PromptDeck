import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, symlink, lstat, readlink, realpath, readdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: path-semantics.mjs SOURCE REVISION OUTPUT_JSON');
const source = resolve(sourceArg), bundle = join(source, 'bin/promptdeck.mjs');
const temporary = await mkdtemp(join(tmpdir(), 'pd-export-path-semantics-'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const children = new Set(), receipts = [], results = [];
const content = 'Independent raw path Ω\r\nexact ending';
const bytes = async path => { try { return await readFile(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };
async function alias(path) { const s = await lstat(path); return { dev: s.dev, ino: s.ino, symbolicLink: s.isSymbolicLink(), target: await readlink(path) }; }
function cli(library, args, input) {
  const child = spawn(process.execPath, [bundle, ...args, '--library', library], { cwd: temporary, env: { ...process.env, PROMPTDECK_LIBRARY: library, PROMPTDECK_HOME: join(temporary, 'unused-home') }, stdio: ['pipe', 'pipe', 'pipe'] });
  children.add(child); const stdout = [], stderr = [];
  const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
  child.stdout.on('data', b => stdout.push(b)); child.stderr.on('data', b => stderr.push(b)); child.stdin.on('error', () => {}); child.stdin.end(input);
  return new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', (status, signal) => { clearTimeout(timer); children.delete(child); const r = { args, library, status, signal, stdoutHex: Buffer.concat(stdout).toString('hex'), stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8') }; receipts.push(r); done(r); });
  });
}
try {
  const root = join(temporary, 'dotdot-case'), lexical = join(root, 'lexical'), physical = join(root, 'physical'), nested = join(physical, 'nested');
  await mkdir(lexical, { recursive: true }); await mkdir(nested, { recursive: true });
  const active = join(lexical, 'library.json'), pathAlias = join(lexical, 'jump');
  await symlink(nested, pathAlias, 'dir');
  const add = await cli(active, ['add', '/independent-path', '--title', 'Independent path'], content);
  if (add.status !== 0) throw Error('Synthetic active fixture failed');
  const sourceBytes = await readFile(active), sourcePayload = JSON.parse(sourceBytes), aliasBefore = await alias(pathAlias);
  // Preserve this argument verbatim so the OS traverses the symlink before .. .
  const rawDestination = lexical + '/jump/../library.json';
  const actualDestination = join(physical, 'library.json');
  const beforeTarget = await bytes(actualDestination), actualParent = await realpath(lexical + '/jump/..');
  const exported = await cli(active, ['export', rawDestination]);
  const targetBytes = await bytes(actualDestination); let backup; try { backup = JSON.parse(targetBytes); } catch { backup = null; }
  const afterSource = await readFile(active), reuse = await cli(active, ['print', '/independent-path', '--exact']);
  const expectedPhysicalParent = await realpath(physical);
  const normalChecks = { supportedDistinctPath: actualParent === expectedPhysicalParent && resolve(rawDestination) === active && actualDestination !== active, destinationInitiallyAbsent: beforeTarget === null, exportSuccess: exported.status === 0 && exported.signal === null, sourceExact: sourceBytes.equals(afterSource), aliasExact: equal(aliasBefore, await alias(pathAlias)), targetBackupExact: backup?.kind === 'promptdeck.backup' && equal(backup.data?.prompts, sourcePayload.prompts) && equal(backup.data?.settings, sourcePayload.settings), reuseExact: reuse.status === 0 && reuse.stdoutHex === Buffer.from(content).toString('hex') };
  results.push({ id: 'raw-symlink-parent-dotdot-distinct-output', active, rawDestination, lexicalResolution: resolve(rawDestination), actualParent, expectedPhysicalParent, actualDestination, sourceBeforeHex: sourceBytes.toString('hex'), sourceAfterHex: afterSource.toString('hex'), targetHex: targetBytes?.toString('hex'), aliasBefore, aliasAfter: await alias(pathAlias), exported, reuse, checks: normalChecks, passed: Object.values(normalChecks).every(Boolean) });
  const danglingRoot = join(temporary, 'dangling-case'); await mkdir(danglingRoot);
  const absentActive = join(danglingRoot, 'active.json'), outputAlias = join(danglingRoot, 'backup-link.json'); await symlink(absentActive, outputAlias, 'file');
  const danglingBefore = { activeHex: (await bytes(absentActive))?.toString('hex') ?? null, alias: await alias(outputAlias), entries: await readdir(danglingRoot) };
  const rejected = await cli(absentActive, ['export', outputAlias]);
  const danglingAfter = { activeHex: (await bytes(absentActive))?.toString('hex') ?? null, alias: await alias(outputAlias), entries: await readdir(danglingRoot) };
  const danglingChecks = { initiallyMissing: danglingBefore.activeHex === null, rejectedActionably: rejected.status !== 0 && rejected.signal === null && /library|destination|same|active|export/i.test(rejected.stderr) && !/Exported backup/i.test(rejected.stderr + rejected.stdout), activeRemainsMissing: danglingAfter.activeHex === null, aliasExact: equal(danglingBefore.alias, danglingAfter.alias), entriesExact: equal(danglingBefore.entries, danglingAfter.entries) };
  results.push({ id: 'dangling-output-symlink-to-absent-active', active: absentActive, destination: outputAlias, before: danglingBefore, after: danglingAfter, rejected, checks: danglingChecks, passed: Object.values(danglingChecks).every(Boolean) });
  const report = { revision, source, node: process.version, evidenceType: 'synthetic actual packaged CLI independent filesystem path semantics', bundleSha256: hash(await readFile(bundle)), runnerSha256: hash(await readFile(new URL(import.meta.url))), scenariosSha256: hash(await readFile(new URL('./path-semantics.json', import.meta.url))), receipts, passed: results.filter(r => r.passed).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, cases: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { for (const child of children) child.kill('SIGKILL'); await rm(temporary, { recursive: true, force: true }); }
