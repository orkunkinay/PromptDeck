import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import { fileURLToPath } from 'node:url';
import { genuineReentry, boundedReport } from './checks.mjs';

const [bundleArg, revision, expectedSha, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs BUNDLE REVISION EXPECTED_SHA256 OUTPUT');
const here = path.dirname(fileURLToPath(import.meta.url));
const bundle = path.resolve(bundleArg);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fixtureBytes = fs.readFileSync(path.join(here, 'fixture.json'));
const fixture = JSON.parse(fixtureBytes);
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pd-live-method-')));
const control = path.join(root, 'control');
fs.mkdirSync(control);
const emptyPath = path.join(root, 'empty-path');
fs.mkdirSync(emptyPath);
const started = Date.now();
const deadline = started + 30000;
const children = new Set();
const pending = [];
let captureBytes = 0;
const maximumBytes = 1024 * 1024;
const report = {
  revision, bundle, bundleSha256: hash(fs.readFileSync(bundle)), expectedSha,
  node: process.version, evidenceType: 'controlled synthetic actual packaged CLI liveness branch; native signal-zero forwarded first',
  hashes: Object.fromEntries(['run.mjs', 'observer.cjs', 'checks.mjs', 'fixture.json'].map(name =>
    [name, hash(fs.readFileSync(path.join(here, name)))]))
};
function abortOwned() { for (const child of children) child.kill('SIGKILL'); }
const timer = setTimeout(abortOwned, 30000);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(predicate, label) {
  while (!predicate()) {
    if (Date.now() >= deadline) throw Error(`Method 30-second cap: ${label}`);
    await delay(5);
  }
}
function publish(file, text) {
  const temporary = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, text);
  fs.renameSync(temporary, file);
}
function read(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function marker(slot, suffix) { return path.join(control, `${slot}.${suffix}`); }
function state(library) {
  return { bytes: fs.readFileSync(library, 'utf8'),
    mtimeNs: fs.statSync(library, { bigint: true }).mtimeNs.toString(),
    claims: fs.readdirSync(path.join(path.dirname(library), `.${path.basename(library)}.promptdeck-writers`)).sort() };
}
function start(slot, library, command, body, mode) {
  if (Date.now() >= deadline) throw Error('No child launch after deadline');
  const args = ['add', command, '--content', body, '--library', library];
  const argv = [...(mode ? ['--require', path.join(here, 'observer.cjs')] : []), bundle, ...args];
  const child = spawn(process.execPath, argv, {
    cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: emptyPath, HOME: root, TMPDIR: root, LANG: 'C.UTF-8',
      ...(mode ? { PD_LIVE_CONTROL: control, PD_LIVE_SLOT: slot, PD_LIVE_LIBRARY: library, PD_LIVE_MODE: mode } : {}) }
  });
  children.add(child);
  const stdout = [], stderr = [];
  for (const [stream, chunks] of [[child.stdout, stdout], [child.stderr, stderr]]) {
    stream.on('data', bytes => {
      captureBytes += bytes.length;
      if (captureBytes > maximumBytes) { abortOwned(); return; }
      chunks.push(bytes);
    });
  }
  const done = new Promise(resolve => {
    child.once('error', error => resolve({ args, pid: child.pid, error: error.message }));
    child.once('close', (status, signal) => {
      children.delete(child);
      resolve({ args, pid: child.pid, status, signal,
        stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8') });
    });
  });
  pending.push(done);
  return { child, done };
}
function exactAdded(library, entries) {
  const saved = JSON.parse(fs.readFileSync(library, 'utf8'));
  return equal(saved.settings, fixture.settings) &&
    equal(saved.prompts.filter(p => p.id === 'unrelated-owner'), fixture.prompts) &&
    saved.prompts.length === fixture.prompts.length + entries.length &&
    entries.every(([command, body]) => saved.prompts.some(p => p.command === command &&
      p.body === body && p.versions.length === 1 && p.versions[0].content === body));
}
try {
  if (report.bundleSha256 !== expectedSha) throw Error('Bundle hash mismatch');
  const library = path.join(root, 'paired.json');
  fs.writeFileSync(library, fixtureBytes);
  const before = { bytes: fs.readFileSync(library, 'utf8'),
    mtimeNs: fs.statSync(library, { bigint: true }).mtimeNs.toString() };
  const a = start('a', library, '/live-a', 'A exact α\n', 'paired');
  const b = start('b', library, '/live-b', 'B exact β\n', 'paired');
  await until(() => fs.existsSync(marker('a', 'claim.json')) && fs.existsSync(marker('b', 'claim.json')), 'two claims');
  const owners = ['a', 'b'].map(slot => ({ slot, ...read(marker(slot, 'claim.json')) }));
  if (owners[0].pid !== a.child.pid || owners[1].pid !== b.child.pid) throw Error('Child handshake PID mismatch');
  const namespace = path.join(root, '.paired.json.promptdeck-writers');
  publish(path.join(control, 'peers.json'), JSON.stringify({ library, namespace, owners }));
  await until(() => fs.existsSync(marker('a', 'scan.json')) && fs.existsSync(marker('b', 'scan.json')), 'two original native scans');
  const scans = ['a', 'b'].map(slot => read(marker(slot, 'scan.json')));
  if (!scans.every(scan => owners.every(owner => scan.entries.some(entry => entry.name === path.basename(owner.claim))))) {
    throw Error('Native snapshots did not both contain both exact claims');
  }
  publish(path.join(control, 'release-scans'), 'native scan snapshots captured');
  await until(() => fs.existsSync(marker('a', 'live.json')) && fs.existsSync(marker('b', 'live.json')), 'two native peer liveness receipts');
  const live = ['a', 'b'].map(slot => read(marker(slot, 'live.json')));
  if (!live.every((receipt, i) => receipt.ownPid === owners[i].pid && receipt.pid === owners[1 - i].pid &&
      receipt.signal === 0 && receipt.result === true && receipt.ownClaim === owners[i].claim &&
      receipt.peerClaim === owners[1 - i].claim && receipt.ownClaimExists && receipt.peerClaimExists)) {
    throw Error('Native peer liveness receipts not exact successful pair');
  }
  publish(path.join(control, 'release-live'), 'both real successful peer checks observed');
  const receipts = await Promise.all([a.done, b.done]);
  const traces = ['a', 'b'].map(slot => read(marker(slot, 'trace.json')));
  const beforeRetry = state(library);
  const genuineReturns = traces.every((trace, i) => genuineReentry(trace, owners[i], owners[1 - i]));
  report.paired = { before, owners, scans, live, receipts, traces, beforeRetry,
    checks: {
      bothPublishedNativeScans: scans.every(scan => owners.every(owner => scan.entries.some(entry => entry.name === path.basename(owner.claim)))),
      bothForwardedNativeChecksSucceeded: live.every(receipt => receipt.result === true && receipt.signal === 0),
      bothGenuineProductReentries: genuineReturns,
      twoBusyRefusals: genuineReturns && receipts.every(receipt => receipt.status === 1 && /busy/i.test(receipt.stderr) && !/Added /.test(receipt.stderr)),
      noReplacement: traces.every(trace => trace.renames.length === 0),
      exactBeforeRetry: before.bytes === beforeRetry.bytes && before.mtimeNs === beforeRetry.mtimeNs,
      claimsRemoved: beforeRetry.claims.length === 0 && traces.every(trace => trace.cleanup.length === 1)
    } };
  if (!Object.values(report.paired.checks).every(Boolean)) throw Error('Paired setup/outcome invalid; stop before retries');
  const retryA = await start('retry-a', library, '/live-a', 'A exact α\n').done;
  const retryB = await start('retry-b', library, '/live-b', 'B exact β\n').done;
  report.retries = { receipts: [retryA, retryB], after: state(library),
    checks: { explicitBothSuccess: [retryA, retryB].every(receipt => receipt.status === 0 && /Added /.test(receipt.stderr)),
      exactBothRecordsAndOriginal: exactAdded(library, [['/live-a', 'A exact α\n'], ['/live-b', 'B exact β\n']]) } };
  if (!Object.values(report.retries.checks).every(Boolean)) throw Error('Explicit retries failed; stop before uncontended arm');
  const singleLibrary = path.join(root, 'uncontended.json');
  fs.writeFileSync(singleLibrary, fixtureBytes);
  const singleReceipt = await start('single', singleLibrary, '/live-single', 'SINGLE exact\n', 'observe').done;
  const singleTrace = read(marker('single', 'trace.json'));
  report.uncontended = { receipt: singleReceipt, trace: singleTrace, after: state(singleLibrary),
    checks: { successfulAdd: singleReceipt.status === 0,
      oneNativeCommit: singleTrace.renames.length === 1 && singleTrace.renames[0].committed,
      noPeerMarker: singleTrace.probes.length === 0 && !fs.existsSync(marker('single', 'live.json')),
      exactRecordAndOriginal: exactAdded(singleLibrary, [['/live-single', 'SINGLE exact\n']]) } };
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  abortOwned();
  report.allChildReceipts = await Promise.all(pending);
  clearTimeout(timer);
  report.childrenSettled = children.size === 0;
  report.elapsedMs = Date.now() - started;
  // Retain any incomplete owned traces on a stopped boundary before deleting synthetic assets.
  report.controlArtifacts = Object.fromEntries(fs.readdirSync(control).filter(name => name.endsWith('.json'))
    .map(name => [name, read(path.join(control, name))]));
  fs.rmSync(root, { recursive: true, force: true });
  report.ownedRootRemoved = !fs.existsSync(root);
}
report.passed = !report.error && ['paired', 'retries', 'uncontended'].every(key =>
  report[key] && Object.values(report[key].checks).every(Boolean));
const published = boundedReport(report, captureBytes, maximumBytes);
const bytes = published.bytes;
fs.writeFileSync(output, bytes, { flag: 'wx' });
console.log(JSON.stringify({ passed: published.value.passed, error: published.value.error,
  paired: report.paired?.checks, retries: report.retries?.checks, uncontended: report.uncontended?.checks,
  elapsedMs: report.elapsedMs, rawBytes: bytes.length,
  childrenSettled: report.childrenSettled, ownedRootRemoved: report.ownedRootRemoved }, null, 2));
