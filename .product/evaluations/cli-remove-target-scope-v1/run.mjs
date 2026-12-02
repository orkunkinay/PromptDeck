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
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-remove-scope-'));
const started = Date.now();
const deadline = started + spec.totalBudgetMs;
const results = [];
const report = {
  revision, bundle, expectedSha,
  bundleSha256: hash(fs.readFileSync(bundle)),
  node: process.version,
  evidenceType: 'synthetic actual packaged CLI; owned file libraries; ignored stdin',
  hashes: Object.fromEntries(['run.mjs', 'scenarios.json', 'fixture.json'].map(name =>
    [name, hash(fs.readFileSync(path.join(here, name)))])),
  results
};

function tree(directory) {
  if (!fs.existsSync(directory)) return null;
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

function command(args, library, environment) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw Error('Overall 90-second execution budget exhausted');
  const before = Date.now();
  const child = spawnSync(process.execPath, [bundle, ...args, '--library', library], {
    env: environment,
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: Math.min(spec.childTimeoutMs, remaining),
    killSignal: 'SIGKILL',
    maxBuffer: 1024 * 1024
  });
  return {
    args, status: child.status, signal: child.signal,
    stdout: child.stdout, stderr: child.stderr,
    error: child.error?.message,
    elapsedMs: Date.now() - before
  };
}

try {
  if (report.bundleSha256 !== expectedSha) throw Error('Bundle SHA256 mismatch');
  const emptyPath = path.join(root, 'empty-path');
  const home = path.join(root, 'home');
  const temporary = path.join(root, 'tmp');
  for (const directory of [emptyPath, home, temporary]) fs.mkdirSync(directory);
  const environment = { PATH: emptyPath, HOME: home, TMPDIR: temporary, LANG: 'C.UTF-8' };

  for (const scenario of spec.cases) {
    if (Date.now() >= deadline) throw Error('Overall execution budget exhausted before case');
    const directory = path.join(root, scenario.id);
    fs.mkdirSync(directory);
    const library = path.join(directory, 'nested', 'library.json');
    const input = structuredClone(fixture.library);
    if (scenario.literal) input.prompts.push(...structuredClone(fixture.literalPrompts));
    if (!scenario.missing) {
      fs.mkdirSync(path.dirname(library));
      fs.writeFileSync(library, JSON.stringify(input, null, 2) + '\n');
    }
    const before = snapshot(library, directory);
    let receipts, checks;

    if (scenario.kind === 'read') {
      receipts = spec.readControls.map(control => ({
        ...control,
        receipt: command(['print', control.token, '--exact'], library, environment)
      }));
      const after = snapshot(library, directory);
      checks = {
        exactVersionAndVariant: receipts.every(item =>
          item.receipt.status === 0 && item.receipt.stdout === item.body),
        wholeBytesExact: before.bytes === after.bytes,
        mtimeExact: before.mtimeNs === after.mtimeNs,
        treeExact: equal(before.tree, after.tree)
      };
      results.push({ id: scenario.id, checks, before, receipts, after });
      continue;
    }

    const receipt = command(['rm', scenario.token, '--yes'], library, environment);
    const after = snapshot(library, directory);
    if (scenario.kind === 'reject') {
      checks = {
        rejected: receipt.status !== null && receipt.status !== 0 && receipt.stdout === '',
        targetAndScopeMessage: receipt.stderr.includes(scenario.token) &&
          /whole[- ]prompts?|entire prompts?/i.test(receipt.stderr) &&
          /command|alias|\bID\b/i.test(receipt.stderr),
        wholeBytesExact: before.bytes === after.bytes && before.exists === after.exists,
        mtimeExact: before.mtimeNs === after.mtimeNs,
        treeExact: equal(before.tree, after.tree)
      };
    } else {
      const saved = after.bytes ? JSON.parse(after.bytes) : null;
      const expectedSurvivors = input.prompts.filter(prompt => prompt.id !== scenario.owner);
      checks = {
        success: receipt.status === 0 && receipt.stdout === '',
        exactAcknowledgedOwner: receipt.stderr.includes(`(${scenario.owner})`),
        exactSurvivingPrompts: equal(saved?.prompts, expectedSurvivors),
        exactSettings: equal(saved?.settings, input.settings),
        validLibraryEnvelope: saved?.kind === input.kind && saved?.schemaVersion === input.schemaVersion
      };
    }
    results.push({ id: scenario.id, token: scenario.token, expectedOwner: scenario.owner,
      checks, before, receipt, after });
  }
  report.passed = results.filter(item => Object.values(item.checks).every(Boolean)).length;
  report.total = spec.cases.length;
  report.assertions = {
    passed: results.reduce((n, item) => n + Object.values(item.checks).filter(Boolean).length, 0),
    total: results.reduce((n, item) => n + Object.values(item.checks).length, 0)
  };
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
  report.ownedRootRemoved = !fs.existsSync(root);
  report.childrenSettled = true; // spawnSync returns only after child closure or timeout termination.
  report.elapsedMs = Date.now() - started;
}
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  passed: report.passed, total: report.total, assertions: report.assertions,
  error: report.error, elapsedMs: report.elapsedMs,
  failures: results.filter(item => !Object.values(item.checks).every(Boolean))
    .map(item => ({ id: item.id, checks: item.checks })),
  ownedRootRemoved: report.ownedRootRemoved, childrenSettled: report.childrenSettled
}, null, 2));
