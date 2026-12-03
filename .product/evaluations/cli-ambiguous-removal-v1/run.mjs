import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import { fileURLToPath } from 'node:url';

const [bundleArg, revision, expectedSha, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs BUNDLE REVISION EXPECTED_SHA256 OUTPUT');
const bundle = path.resolve(bundleArg);
const here = path.dirname(fileURLToPath(import.meta.url));
const spec = JSON.parse(fs.readFileSync(path.join(here, 'scenarios.json')));
const fixture = JSON.parse(fs.readFileSync(path.join(here, 'fixture.json')));
const hash = value => createHash('sha256').update(value).digest('hex');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-ambiguous-remove-'));
const started = Date.now();
const deadline = started + spec.totalBudgetMs;
const results = [];
const report = {
  revision, bundle, expectedSha,
  bundleSha256: hash(fs.readFileSync(bundle)), node: process.version,
  evidenceType: 'synthetic actual packaged CLI import then removal; isolated owned file libraries',
  hashes: Object.fromEntries(['run.mjs', 'scenarios.json', 'fixture.json'].map(name =>
    [name, hash(fs.readFileSync(path.join(here, name)))])),
  results
};

function tree(directory) {
  return fs.readdirSync(directory).sort().map(name => {
    const file = path.join(directory, name);
    const stat = fs.statSync(file);
    return stat.isDirectory()
      ? { name, directory: true, children: tree(file) }
      : { name, directory: false, sha256: hash(fs.readFileSync(file)) };
  });
}

function snapshot(library, directory) {
  const exists = fs.existsSync(library);
  return {
    exists,
    bytes: exists ? fs.readFileSync(library, 'utf8') : null,
    mtimeNs: exists ? fs.statSync(library, { bigint: true }).mtimeNs.toString() : null,
    tree: tree(directory)
  };
}

function cli(args, library, env) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw Error('Overall 90-second budget exhausted');
  const start = Date.now();
  const child = spawnSync(process.execPath, [bundle, ...args, '--library', library], {
    cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    timeout: Math.min(spec.childTimeoutMs, remaining), killSignal: 'SIGKILL',
    maxBuffer: 1024 * 1024
  });
  return {
    args, status: child.status, signal: child.signal,
    stdout: child.stdout, stderr: child.stderr,
    error: child.error?.message, elapsedMs: Date.now() - start
  };
}

try {
  if (report.bundleSha256 !== expectedSha) throw Error('Bundle SHA256 mismatch');
  const emptyPath = path.join(root, 'empty-path');
  const home = path.join(root, 'home');
  const temporary = path.join(root, 'tmp');
  for (const directory of [emptyPath, home, temporary]) fs.mkdirSync(directory);
  const env = { PATH: emptyPath, HOME: home, TMPDIR: temporary, LANG: 'C.UTF-8' };

  for (const scenario of spec.cases) {
    if (Date.now() >= deadline) throw Error('Budget exhausted before case');
    const directory = path.join(root, scenario.id);
    fs.mkdirSync(directory);
    const backup = structuredClone(fixture);
    backup.data.prompts = scenario.order.map(id =>
      structuredClone(fixture.data.prompts.find(prompt => prompt.id === id)));
    const backupPath = path.join(directory, 'backup.json');
    const backupBytes = JSON.stringify(backup, null, 2) + '\n';
    fs.writeFileSync(backupPath, backupBytes);
    const library = path.join(directory, 'library.json');
    const imported = cli(['import', backupPath, '--mode', 'replace'], library, env);
    const before = snapshot(library, directory);
    const saved = before.bytes ? JSON.parse(before.bytes) : null;
    const checks = {
      importSuccess: imported.status === 0,
      importedRecordsAndOrderExact: equal(saved?.prompts, backup.data.prompts),
      importedSettingsExact: equal(saved?.settings, backup.data.settings)
    };
    if (!Object.values(checks).every(Boolean)) {
      results.push({ id: scenario.id, checks, imported, before, preconditionFailed: true });
      throw Error(`Import precondition failed in ${scenario.id}; no removal launched`);
    }

    const receipt = cli(['rm', scenario.token, '--yes'], library, env);
    const after = snapshot(library, directory);
    if (scenario.kind === 'reject') {
      Object.assign(checks, {
        rejected: receipt.status !== null && receipt.status !== 0 && receipt.stdout === '',
        actionableAmbiguity: receipt.stderr.includes(scenario.token) &&
          /ambig|multiple.*(?:prompt|owner)|more than one/i.test(receipt.stderr) &&
          /unique|unambiguous|different.*(?:command|alias|ID)/i.test(receipt.stderr),
        wholeBytesExact: before.bytes === after.bytes,
        mtimeExact: before.mtimeNs === after.mtimeNs,
        treeExact: equal(before.tree, after.tree)
      });
    } else {
      const remaining = after.bytes ? JSON.parse(after.bytes) : null;
      Object.assign(checks, {
        removalSuccess: receipt.status === 0 && receipt.stdout === '',
        acknowledgedExactOwner: receipt.stderr.includes(`(${scenario.owner})`),
        survivingRecordsExact: equal(remaining?.prompts,
          backup.data.prompts.filter(prompt => prompt.id !== scenario.owner)),
        settingsExact: equal(remaining?.settings, backup.data.settings),
        sourceBackupExact: fs.readFileSync(backupPath, 'utf8') === backupBytes
      });
    }
    results.push({ id: scenario.id, token: scenario.token, expectedOwner: scenario.owner,
      imported, checks, before, receipt, after });
  }
  report.passed = results.filter(result => Object.values(result.checks).every(Boolean)).length;
  report.total = spec.cases.length;
  report.assertions = {
    passed: results.reduce((n, result) => n + Object.values(result.checks).filter(Boolean).length, 0),
    total: results.reduce((n, result) => n + Object.values(result.checks).length, 0)
  };
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
  report.ownedRootRemoved = !fs.existsSync(root);
  report.childrenSettled = true;
  report.elapsedMs = Date.now() - started;
}
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  passed: report.passed, total: report.total, assertions: report.assertions,
  error: report.error, elapsedMs: report.elapsedMs,
  failures: results.filter(result => !Object.values(result.checks).every(Boolean))
    .map(result => ({ id: result.id, checks: result.checks })),
  ownedRootRemoved: report.ownedRootRemoved, childrenSettled: report.childrenSettled
}, null, 2));
