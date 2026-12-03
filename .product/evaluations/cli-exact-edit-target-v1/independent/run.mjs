// Source preparation only. Later exact release and owned external process-group supervisor required.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { released, sha } from './release.mjs';
import { assess, assessStale, exact } from './gates.mjs';
const [releasePath, output, parent] = process.argv.slice(2);
if (!parent || !output) throw Error('EXACT_RELEASE NEW_RAW_JSON EXPLICIT_EMPTY_OWNED_PARENT required');
const release = await released(releasePath);
const here = path.dirname(fileURLToPath(import.meta.url));
const protocol = JSON.parse(fs.readFileSync(path.join(here, 'protocol.json')));
const fixture = JSON.parse(fs.readFileSync(path.join(here, 'fixture.json')));
const ownedRoot = fs.realpathSync(parent);
if (path.dirname(ownedRoot) !== fs.realpathSync('/tmp') || !path.basename(ownedRoot).startsWith('promptdeck-owned-') ||
  fs.readdirSync(ownedRoot).length || fs.statSync(ownedRoot).uid !== process.getuid()) throw Error('Exact empty private supervisor-owned parent required');
fs.closeSync(fs.openSync(output, 'wx', 0o600));
const deadline = Date.now() + protocol.limits.overallMs;
const report = { kind: protocol.kind, release, ownedRoot, cases: [], outcome: 'incomplete', cleanup: {} };
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
let activeChild;
function save() {
  const text = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(text) > protocol.limits.rawBytes) throw Error('Raw cap; first previous checkpoint retained');
  fs.writeFileSync(output, text);
}
function tree(directory) {
  return fs.readdirSync(directory).sort().flatMap(name => {
    const filename = path.join(directory, name), st = fs.lstatSync(filename, { bigint: true });
    if (st.isSymbolicLink()) throw Error('Unexpected owned symlink');
    const row = { path: filename, mode: Number(st.mode & 0o777n), mtimeNs: String(st.mtimeNs), inode: String(st.ino) };
    return st.isDirectory() ? [{ ...row, type: 'directory' }, ...tree(filename)]
      : [{ ...row, type: 'file', bytes: Number(st.size), sha256: sha(fs.readFileSync(filename)) }];
  });
}
function snapshot(record) {
  const exists = fs.existsSync(record.libraryPath);
  const bytes = exists ? fs.readFileSync(record.libraryPath) : null;
  return { exists, base64: bytes?.toString('base64') ?? null, text: bytes?.toString('utf8') ?? null,
    data: bytes ? JSON.parse(bytes) : null, sha256: bytes ? sha(bytes) : null,
    mtimeNs: exists ? fs.statSync(record.libraryPath, { bigint: true }).mtimeNs.toString() : null,
    tree: tree(record.directory) };
}
function environment(record, held = false) {
  return { ...process.env, PROMPTDECK_LIBRARY: record.libraryPath, TMPDIR: record.control,
    EDITOR: quote(process.execPath) + ' ' + quote(path.join(here, 'editor.cjs')), VISUAL: '',
    PD104_CONTROL: record.control, PD104_HELD: held ? '1' : '0', PD104_EDITOR_BODY: fixture.editorMarker };
}
function completed(args, child, startedAt) {
  const stdout = child.stdout ?? Buffer.alloc(0), stderr = child.stderr ?? Buffer.alloc(0);
  return { args, pid: child.pid, startedAt, finishedAt: Date.now(), status: child.status, signal: child.signal,
    error: child.error ? { code: child.error.code, message: child.error.message } : null,
    stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8'),
    stdoutBase64: stdout.toString('base64'), stderrBase64: stderr.toString('base64'),
    stdoutSha256: sha(stdout), stderrSha256: sha(stderr),
    reaped: Number.isInteger(child.status) || Boolean(child.signal) };
}
function command(record, args) {
  const remaining = deadline - Date.now(); if (remaining <= 0) throw Error('Overall90s before subprocess');
  const startedAt = Date.now();
  const child = spawnSync(process.execPath, [release.bundle, ...args, '--library', record.libraryPath], {
    cwd: record.directory, env: environment(record), stdio: ['ignore', 'pipe', 'pipe'],
    timeout: Math.min(protocol.limits.processMs, remaining), maxBuffer: protocol.limits.streamBytes, killSignal: 'SIGKILL'
  });
  const receipt = completed(args, child, startedAt);
  receipt.executable = process.execPath; receipt.argv = [release.bundle, ...args, '--library', record.libraryPath];
  record.processes.push(receipt); save();
  if (receipt.error || receipt.signal || !receipt.reaped) throw Error('First subprocess resource/launch fault');
  return receipt;
}
async function awaitFile(filename) {
  const until = Math.min(deadline, Date.now() + protocol.limits.editorWaitMs);
  while (!fs.existsSync(filename)) {
    if (Date.now() >= until) throw Error('Owned editor coordination cap');
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  return JSON.parse(fs.readFileSync(filename));
}
function editorRecords(record) {
  const opened = path.join(record.control, 'editor-opened.json'), outcome = path.join(record.control, 'editor-outcome.json');
  if (fs.existsSync(opened)) record.editorOpened = JSON.parse(fs.readFileSync(opened));
  if (fs.existsSync(outcome)) record.editorOutcome = JSON.parse(fs.readFileSync(outcome));
  const invocationLog = path.join(record.control, 'editor-invocations.jsonl');
  record.editorInvocations = fs.existsSync(invocationLog) ? fs.readFileSync(invocationLog, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
  record.editorInvocationCount = record.editorInvocations.length;
  if (record.editorOpened) {
    try { process.kill(record.editorOpened.pid, 0); record.editorProcessAbsent = false; }
    catch (error) { if (error.code !== 'ESRCH') throw error; record.editorProcessAbsent = true; }
  }
}
async function stale(record, scenario) {
  let stdout = Buffer.alloc(0), stderr = Buffer.alloc(0);
  const args = ['edit', scenario.token, '--edit'], startedAt = Date.now();
  const child = activeChild = spawn(process.execPath, [release.bundle, ...args, '--library', record.libraryPath], {
    cwd: record.directory, env: environment(record, true), stdio: ['ignore', 'pipe', 'pipe']
  });
  record.activeEditorProcess = { pid: child.pid, startedAt, args, reaped: false }; save();
  let outputCap = false;
  child.stdout.on('data', bytes => { stdout = Buffer.concat([stdout, bytes]); if (stdout.length > protocol.limits.streamBytes) { outputCap = true; child.kill('SIGKILL'); } });
  child.stderr.on('data', bytes => { stderr = Buffer.concat([stderr, bytes]); if (stderr.length > protocol.limits.streamBytes) { outputCap = true; child.kill('SIGKILL'); } });
  let fault;
  child.once('error', error => { fault = error; });
  const done = new Promise(resolve => child.once('close', (status, signal) => resolve({ status, signal })));
  const timer = setTimeout(() => child.kill('SIGKILL'), Math.max(1, Math.min(protocol.limits.heldProcessMs, deadline - Date.now())));
  try {
    record.editorOpened = await awaitFile(path.join(record.control, 'editor-opened.json'));
    record.concurrent = command(record, ['edit', '/literal-alias-owner', '--content', fixture.concurrentMarker, '--minor']);
    record.beforeRelease = snapshot(record); save();
    fs.writeFileSync(path.join(record.control, 'release'), 'one deliberate editor exit\n', { mode: 0o600 });
    const result = await done;
    record.edit = completed(args, { ...result, pid: child.pid, stdout, stderr, error: fault }, startedAt);
    record.outputCap = outputCap; record.processes.push(record.edit); record.activeEditorProcess.reaped = record.edit.reaped; activeChild = undefined;
  } finally { clearTimeout(timer); }
}
try {
  save();
  for (const scenario of protocol.cases) {
    if (Date.now() >= deadline) throw Error('Overall90s before case');
    const directory = path.join(ownedRoot, scenario.id); fs.mkdirSync(directory, { mode: 0o700 });
    const record = { id: scenario.id, scenario, directory, control: path.join(directory, 'scratch'), processes: [] };
    report.cases.push(record); fs.mkdirSync(record.control, { mode: 0o700 });
    const first = scenario.route.includes('first') || scenario.route === 'first-positive';
    record.libraryPath = path.join(directory, ...(first ? ['future', 'library.json'] : ['library.json']));
    if (!first) {
      const initial = structuredClone(fixture.library);
      if (scenario.ambiguous) initial.prompts.push(fixture.ambiguousExtra);
      fs.writeFileSync(record.libraryPath, JSON.stringify(initial, null, 2) + '\n', { mode: 0o600 });
      record.expectedSetup = initial;
    }
    try {
      record.before = snapshot(record);
      record.exactSetup = first ? !record.before.exists && !fs.existsSync(path.dirname(record.libraryPath))
        : exact(record.before.data, record.expectedSetup);
      save();
      if (!record.exactSetup) throw Error('Exact independent setup mismatch');
      if (scenario.id === 'literal-alias-minor') {
        const base = fixture.library.prompts.find(p => p.id === 'incident-owner');
        record.reuseControls = [
          { token: '/incident:v1', expected: base.versions.find(v => v.id === 'v1').content },
          { token: '/emergency:brief', expected: base.variants.find(v => v.suffix === 'brief').content }
        ].map(control => ({ ...control, receipt: command(record, ['print', control.token, '--exact']) }));
        record.reuseControlsVerified = record.reuseControls.every(c => c.receipt.status === 0 && c.receipt.stdout === c.expected && !c.receipt.stderr);
        const afterReads = snapshot(record);
        if (!record.reuseControlsVerified || afterReads.base64 !== record.before.base64 || afterReads.mtimeNs !== record.before.mtimeNs) throw Error('Exact immutable version/variant read setup failed');
      }
      if (scenario.route === 'first-positive') {
        const reference = { ...record, libraryPath: path.join(directory, 'seed-reference.json') };
        record.seedReferenceProcess = command(reference, ['list', '--json']);
        if (record.seedReferenceProcess.status !== 0) throw Error('Same-package seed reference failed');
        record.seedReference = snapshot(reference);
        if (fs.existsSync(record.libraryPath)) throw Error('Target first-use library initialized before edit');
      }
      if (scenario.route === 'stale') await stale(record, scenario);
      else {
        const args = ['edit', scenario.token];
        if (scenario.route.startsWith('editor')) {
          args.push('--edit'); if (scenario.route.endsWith('new')) args.push('--new-version');
        } else if (scenario.route.startsWith('no-input')) args.push('--minor');
        else { args.push('--content', fixture.marker); if (!scenario.route.endsWith('new')) args.push('--minor'); }
        record.edit = command(record, args);
      }
      record.after = snapshot(record); editorRecords(record);
      if (scenario.ownerId && !scenario.route.startsWith('no-input') && scenario.route !== 'stale' && record.edit.status === 0) {
        const actualOwner = record.after.data.prompts.find(p => p.id === scenario.ownerId);
        record.readback = command(record, ['print', actualOwner.command, '--exact']);
        const expectedBody = scenario.route.startsWith('editor') ? fixture.editorMarker : fixture.marker;
        record.readbackVerified = record.readback.status === 0 && record.readback.stdout === expectedBody && !record.readback.stderr;
        const readState = snapshot(record);
        record.readbackVerified &&= readState.base64 === record.after.base64 && readState.mtimeNs === record.after.mtimeNs;
      }
      record.futureParentAbsent = !fs.existsSync(path.join(directory, 'future'));
      const residual = state => state.tree.filter(row => row.type === 'file').map(row => ({ path: row.path, sha256: row.sha256, mode: row.mode }));
      record.residualFileSetExact = exact(residual(record.before), residual(record.after));
      if (scenario.route === 'stale') {
        record.retained = record.after.tree.filter(row => row.type === 'file').flatMap(row => {
          const content = fs.readFileSync(row.path, 'utf8');
          if (content !== record.editorOutcome?.edited) return [];
          const parentMode = fs.statSync(path.dirname(row.path)).mode & 0o777;
          return [{ path: row.path, exactEditedBytes: true, private: (row.mode & 0o077) === 0 || (parentMode & 0o077) === 0,
            advertised: record.edit.stderr.includes(row.path) || record.edit.stderr.includes(fs.realpathSync(row.path)), mode: row.mode, parentMode }];
        });
        record.assessment = assessStale(record, fixture);
      } else record.assessment = assess(record, scenario, fixture);
      record.complete = record.assessment.observationValid;
      await save();
    } catch (error) {
      record.failure = String(error.stack ?? error);
      try { record.firstFault = snapshot(record); } catch (fault) { record.snapshotFault = String(fault); }
      save(); throw error;
    }
    if (!record.complete) throw Error('First incomplete independent observation; no retry');
  }
  if (Date.now() >= deadline) throw Error('Overall90s after observations');
  report.outcome = 'observed-awaiting-external-process-containment';
} catch (error) { report.failure = String(error.stack ?? error); process.exitCode = 1; }
finally {
  if (activeChild) { activeChild.kill('SIGKILL'); report.cleanup.pendingChildRequiresExternalQuiescence = activeChild.pid; }
  report.cleanup.allDirectProcessesReaped = !activeChild && report.cases.every(r => r.processes.every(p => p.reaped));
  report.cleanup.deadlineMet = Date.now() < deadline;
  // Preserve all owned draft/files until the external supervisor verifies exact process quiescence.
  report.cleanup.preservedRoot = ownedRoot; save();
}
console.log(JSON.stringify({ outcome: report.outcome, cases: report.cases.map(r => ({ id: r.id,
  valid: r.assessment?.observationValid, passed: r.assessment?.passed, failure: r.failure })), cleanup: report.cleanup }));
