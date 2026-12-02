import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, symlink, link, lstat, readlink, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT_JSON');
const source = resolve(sourceArg), bundle = join(source, 'bin/promptdeck.mjs');
const here = dirname(fileURLToPath(import.meta.url));
const scenarioBytes = await readFile(join(here, 'scenarios.json')), scenarios = JSON.parse(scenarioBytes);
const runnerBytes = await readFile(fileURLToPath(import.meta.url));
const temporary = await mkdtemp(join(tmpdir(), 'pd-export-independent-'));
const children = new Set(), results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const content = 'Independent Ω\r\nsecond line\u0000tail';
const receipts = [];
function cli(args, library, environmentLibrary = library, input) {
  const env = { ...process.env, PROMPTDECK_HOME: join(temporary, 'unused-home'), PROMPTDECK_LIBRARY: environmentLibrary };
  const fullArgs = library ? [...args, '--library', library] : args;
  const child = spawn(process.execPath, [bundle, ...fullArgs], { cwd: temporary, env, stdio: ['pipe', 'pipe', 'pipe'] });
  children.add(child);
  const stdout = [], stderr = [];
  const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
  child.stdout.on('data', value => stdout.push(value)); child.stderr.on('data', value => stderr.push(value));
  child.stdin.on('error', () => {}); child.stdin.end(input);
  return new Promise((resolveReceipt, reject) => {
    child.once('error', error => { clearTimeout(timer); children.delete(child); reject(error); });
    child.once('close', (status, signal) => {
      clearTimeout(timer); children.delete(child);
      const receipt = { args: fullArgs, environmentLibrary, status, signal, stdout: Buffer.concat(stdout).toString('utf8'), stdoutHex: Buffer.concat(stdout).toString('hex'), stderr: Buffer.concat(stderr).toString('utf8') };
      receipts.push(receipt); resolveReceipt(receipt);
    });
  });
}
const bytes = async path => { try { return await readFile(path); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };
const identity = async path => { try { const s = await stat(path); const l = await lstat(path); return { dev: s.dev, ino: s.ino, isSymbolicLink: l.isSymbolicLink(), ...(l.isSymbolicLink() ? { link: await readlink(path) } : {}) }; } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };
const usefulRejection = result => result.status !== 0 && result.signal === null && /library|destination|same|active|export/i.test(result.stderr) && !/Exported backup/i.test(result.stderr + result.stdout);
try {
  const seedLibrary = join(temporary, 'seed-library.json');
  const seedAdd = await cli(['add', '/independent-export', '--title', 'Independent export', '--alias', 'independent-reuse'], seedLibrary, seedLibrary, content);
  if (seedAdd.status !== 0) throw Error('Synthetic add precondition failed');
  const fixture = await readFile(seedLibrary), fixturePayload = JSON.parse(fixture);
  const fixturePrint = await cli(['print', '/independent-reuse', '--exact'], seedLibrary);
  if (fixturePrint.stdoutHex !== Buffer.from(content).toString('hex')) throw Error('Synthetic reuse precondition failed');
  for (const id of scenarios) {
    const directory = join(temporary, id); await mkdir(directory);
    const real = join(directory, 'real'); await mkdir(real);
    const original = join(real, 'active.json');
    const backup = join(directory, 'existing-backup.json');
    const sentinel = Buffer.from('Existing backup deliberately replaceable\n');
    let active = original, destination = original, envLibrary = original, explicitLibrary = original;
    let expectedReject = true, firstUse = false, aliasPath;
    if (id !== 'first-use-same-missing-path') await writeFile(original, fixture);
    await writeFile(backup, sentinel);
    if (id === 'active-parent-symlink-output-real' || id === 'environment-parent-alias-self-export') {
      aliasPath = join(directory, 'parent-alias'); await symlink(real, aliasPath, 'dir'); active = join(aliasPath, 'active.json'); explicitLibrary = active; envLibrary = active;
      if (id === 'environment-parent-alias-self-export') explicitLibrary = null;
    } else if (id === 'active-file-symlink-output-real') {
      aliasPath = join(directory, 'configured-library.json'); await symlink(original, aliasPath, 'file'); active = aliasPath; explicitLibrary = active; envLibrary = active;
    } else if (id === 'active-hardlink-output-original') {
      aliasPath = join(directory, 'configured-hardlink.json'); await link(original, aliasPath); active = aliasPath; explicitLibrary = active; envLibrary = active;
    } else if (id === 'explicit-library-beats-environment-reject') {
      envLibrary = backup;
    } else if (id === 'explicit-library-beats-environment-ordinary-overwrite') {
      envLibrary = backup; destination = backup; expectedReject = false;
    } else if (id === 'first-use-same-missing-path') {
      firstUse = true;
    } else if (id === 'ordinary-linked-backup-and-stdout') {
      aliasPath = join(directory, 'backup-alias.json'); await symlink(backup, aliasPath, 'file'); destination = aliasPath; expectedReject = false;
    }
    const before = { activeHex: (await bytes(original))?.toString('hex') ?? null, backupHex: (await bytes(backup))?.toString('hex') ?? null, alias: aliasPath ? await identity(aliasPath) : null, activeIdentity: await identity(active), destinationIdentity: await identity(destination) };
    const result = await cli(['export', destination], explicitLibrary, envLibrary);
    const afterBytes = await bytes(original), backupBytes = await bytes(backup);
    const after = { activeHex: afterBytes?.toString('hex') ?? null, backupHex: backupBytes?.toString('hex') ?? null, alias: aliasPath ? await identity(aliasPath) : null };
    const checks = {};
    let reuse, stdoutExport, exportPayload;
    if (firstUse) {
      checks.rejected = usefulRejection(result);
      checks.uncreated = afterBytes === null;
      checks.otherBackupExact = after.backupHex === before.backupHex;
    } else if (expectedReject) {
      checks.rejected = usefulRejection(result);
      checks.activeBytesExact = after.activeHex === before.activeHex;
      checks.otherBackupExact = after.backupHex === before.backupHex;
      checks.aliasIdentityExact = equal(before.alias, after.alias);
      reuse = await cli(['print', '/independent-reuse', '--exact'], explicitLibrary, envLibrary);
      checks.reuseExact = reuse.status === 0 && reuse.stdoutHex === Buffer.from(content).toString('hex');
    } else {
      checks.exportSucceeded = result.status === 0 && result.signal === null;
      checks.activeBytesExact = after.activeHex === before.activeHex;
      try { exportPayload = JSON.parse(backupBytes); } catch { exportPayload = null; }
      checks.validBackup = exportPayload?.kind === 'promptdeck.backup' && equal(exportPayload?.data?.prompts, fixturePayload.prompts) && equal(exportPayload?.data?.settings, fixturePayload.settings);
      checks.aliasIdentityExact = equal(before.alias, after.alias);
      reuse = await cli(['print', '/independent-reuse', '--exact'], explicitLibrary, envLibrary);
      checks.reuseExact = reuse.status === 0 && reuse.stdoutHex === Buffer.from(content).toString('hex');
      if (id === 'ordinary-linked-backup-and-stdout') {
        stdoutExport = await cli(['export'], explicitLibrary, envLibrary);
        let parsed; try { parsed = JSON.parse(stdoutExport.stdout); } catch { parsed = null; }
        checks.stdoutExactBackup = stdoutExport.status === 0 && parsed?.kind === exportPayload?.kind && parsed?.schemaVersion === exportPayload?.schemaVersion && equal(parsed?.data, exportPayload?.data);
        checks.sourceAfterStdoutExact = (await readFile(original)).equals(fixture);
      }
    }
    results.push({ id, expectedReject, active, destination, before, result, after, reuse, stdoutExport, exportPayload, checks, passed: Object.values(checks).every(Boolean) });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  const paths = ['bin/promptdeck.mjs', 'src/cli/run.ts', 'src/core/fileStore.ts'];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(join(source, path))) })));
  const report = { revision, source, node: process.version, evidenceType: 'synthetic actual packaged CLI independent export destination boundary', runnerSha256: hash(runnerBytes), scenarioSha256: hash(scenarioBytes), fixtureSha256: hash(fixture), artifacts, contentHex: Buffer.from(content).toString('hex'), seedAdd, fixturePrint, receipts, passed: results.filter(r => r.passed).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { for (const child of children) child.kill('SIGKILL'); await rm(temporary, { recursive: true, force: true }); }
