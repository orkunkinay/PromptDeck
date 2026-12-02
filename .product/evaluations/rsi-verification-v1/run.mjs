import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { tmpdir, platform, arch, loadavg } from 'node:os';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const [mode, ...args] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../../..');
const scenarioBytes = await readFile(join(here, 'scenarios.json')), contract = JSON.parse(scenarioBytes);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const temporary = await mkdtemp(join(tmpdir(), 'pd-rsi-verification-'));
const children = new Set();
const git = (cwd, ...parameters) => execFileSync('git', parameters, { cwd });
const phases = ['remember', 'observe', 'hypothesise', 'prioritise', 'challenge', 'experiment', 'evaluate', 'independent-review', 'decide', 'learn', 'improve-loop', 'repeat'];
const exists = path => access(path).then(() => true, () => false);
const statePath = directory => join(directory, '.product/rsi/state.json');
const median = values => { const sorted = [...values].sort((a, b) => a - b); return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2; };
async function scriptRoot(name, source, committedState, gitDirectory) {
  const directory = join(temporary, name); await mkdir(join(directory, 'scripts'), { recursive: true }); await mkdir(join(directory, '.product/rsi'), { recursive: true });
  const scriptBytes = await readFile(join(source, 'scripts/product-rsi.mjs'));
  await writeFile(join(directory, 'scripts/product-rsi.mjs'), scriptBytes); await writeFile(statePath(directory), committedState);
  if (gitDirectory) {
    git(directory, 'init', '-q');
    await writeFile(join(directory, '.git/objects/info/alternates'), join(gitDirectory, 'objects') + '\n');
    git(directory, 'update-ref', 'HEAD', contract.healthyRevision);
    git(directory, 'read-tree', contract.healthyRevision);
  }
  return { directory, scriptSha256: hash(scriptBytes), stateSha256: hash(committedState) };
}
function command(directory, parameters, timed = false) {
  const script = join(directory, 'scripts/product-rsi.mjs');
  const memory = timed && platform() === 'darwin';
  const executable = memory ? '/usr/bin/time' : process.execPath;
  const argv = memory ? ['-l', process.execPath, script, ...parameters] : [script, ...parameters];
  const child = spawn(executable, argv, { cwd: directory, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child); const stdout = [], stderr = [], started = performance.now();
  const timer = setTimeout(() => child.kill('SIGKILL'), 60000);
  child.stdout.on('data', b => stdout.push(b)); child.stderr.on('data', b => stderr.push(b));
  return new Promise((done, reject) => {
    child.once('error', error => { clearTimeout(timer); children.delete(child); reject(error); });
    child.once('close', (status, signal) => {
      clearTimeout(timer); children.delete(child); const errorOutput = Buffer.concat(stderr).toString('utf8');
      const rss = errorOutput.match(/(\d+)\s+maximum resident set size/);
      done({ executable, argv, status, signal, seconds: (performance.now() - started) / 1000, stdout: Buffer.concat(stdout).toString('utf8'), stderr: errorOutput, ...(rss ? { maximumResidentSetSizeBytes: Number(rss[1]) } : {}) });
    });
  });
}
const empty = () => ({ version: 1, defaults: { minutes: 45, iterations: 2 }, sessions: [], completed: [], active: null });
const encode = state => Buffer.from(JSON.stringify(state, null, 2) + '\n');
async function fixtureRepository(directory) {
  git(directory, 'init', '-q'); await mkdir(join(directory, '.product/evidence'), { recursive: true });
  const evidence = '.product/evidence/binary evidence with spaces.bin';
  const payload = Buffer.concat([Buffer.from('Protocol-looking line\n0000 blob 17\n'), Buffer.from([0, 10, 13, 10, 255, 0]), Buffer.from('tail without LF')]);
  await writeFile(join(directory, evidence), payload); git(directory, 'add', '--', evidence);
  const ident = git(root, 'var', 'GIT_AUTHOR_IDENT').toString('utf8'); const match = ident.match(/^(.*) <(.*)> \d+ [+-]\d+\s*$/);
  if (!match) throw Error('Configured Git identity unavailable for synthetic fixture');
  execFileSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Synthetic committed evidence fixture'], { cwd: directory, env: { ...process.env, GIT_AUTHOR_NAME: match[1], GIT_AUTHOR_EMAIL: match[2], GIT_COMMITTER_NAME: match[1], GIT_COMMITTER_EMAIL: match[2], GIT_AUTHOR_DATE: '2026-12-02T00:00:00Z', GIT_COMMITTER_DATE: '2026-12-02T00:00:00Z' } });
  const revision = git(directory, 'rev-parse', 'HEAD').toString('utf8').trim();
  const checkpoint = phase => ({ phase, time: '2026-12-02T00:00:00Z', evidence, revision, sha256: hash(payload), ...(phase === 'decide' ? { result: 'accept' } : {}) });
  const full = () => ({ ...empty(), completed: [{ id: 'synthetic-complete', startedAt: '2026-12-02T00:00:00Z', checkpoints: phases.map(checkpoint) }] });
  const partial = () => ({ ...empty(), active: { id: 'synthetic-active', startedAt: '2026-12-02T00:00:00Z', checkpoints: [checkpoint('remember')] } });
  return { evidence, payload, revision, checkpoint, full, partial };
}
async function unchanged(directory, beforeState, beforeEvidence, evidence) {
  const index = git(directory, 'diff', '--cached', '--name-status');
  const head = git(directory, 'rev-parse', 'HEAD').toString('utf8').trim();
  return { ledger: (await readFile(statePath(directory))).equals(beforeState), evidence: (await readFile(join(directory, evidence))).equals(beforeEvidence), cleanIndex: index.length === 0, head };
}
async function correctness(sourceArg, revision, output) {
  if (!output) throw Error('Usage: run.mjs correctness SOURCE REVISION OUTPUT_JSON');
  const source = resolve(sourceArg), historical = git(root, 'show', contract.healthyRevision + ':.product/rsi/state.json');
  if (!(await readFile(join(source, 'scripts/product-rsi.mjs'))).equals(git(root, 'show', revision + ':scripts/product-rsi.mjs'))) throw Error('Checker source does not match declared committed revision');
  const historicalState = JSON.parse(historical), count = historicalState.completed.reduce((sum, item) => sum + item.checkpoints.length, 0) + (historicalState.active?.checkpoints.length ?? 0);
  if (count !== contract.healthyCheckpoints) throw Error('Historical healthy checkpoint count changed');
  const gitDirectory = resolve(root, git(root, 'rev-parse', '--git-dir').toString('utf8').trim());
  const healthy = await scriptRoot('healthy', source, historical, gitDirectory);
  const synthetic = await scriptRoot('synthetic', source, encode(empty()));
  const f = await fixtureRepository(synthetic.directory), cases = [];
  for (const specification of contract.correctness) {
    let directory = synthetic.directory, state = empty(), content = f.payload;
    if (specification.id === 'exact-historical-ledger') directory = healthy.directory;
    else if (specification.id === 'resumable-ledger') state = f.partial();
    else if (specification.id !== 'empty-ledger') state = f.full();
    if (specification.id === 'working-copy-drift') content = Buffer.from('Uncommitted wrong text\0\n');
    if (specification.id === 'phase-order') state.completed[0].checkpoints[0].phase = 'observe';
    if (specification.id === 'invalid-decision') state.completed[0].checkpoints[8].result = 'unsupported';
    if (specification.id === 'invalid-revision') state.completed[0].checkpoints[0].revision = 'invalid';
    if (specification.id === 'missing-revision') state.completed[0].checkpoints[0].revision = '0'.repeat(40);
    if (specification.id === 'missing-blob-path') state.completed[0].checkpoints[0].evidence = '.product/evidence/missing.bin';
    if (specification.id === 'wrong-digest') state.completed[0].checkpoints[0].sha256 = '0'.repeat(64);
    if (specification.id === 'later-repeated-reference-wrong-digest') state.completed[0].checkpoints[11].sha256 = '0'.repeat(64);
    if (specification.id === 'duplicate-iteration') state.completed.push(structuredClone(state.completed[0]));
    if (specification.id === 'incomplete-completed-iteration') state.completed[0].checkpoints.pop();
    if (specification.id === 'unsupported-ledger-version') state.version = 2;
    if (directory === synthetic.directory) { await writeFile(statePath(directory), encode(state)); await writeFile(join(directory, f.evidence), content); }
    const beforeState = await readFile(statePath(directory));
    const beforeEvidence = directory === synthetic.directory ? await readFile(join(directory, f.evidence)) : null;
    const headBefore = git(directory, 'rev-parse', 'HEAD').toString('utf8').trim();
    const indexBefore = await readFile(join(directory, '.git/index'));
    const refsBefore = git(directory, 'for-each-ref', '--format=%(refname) %(objectname)');
    const receipt = await command(directory, ['check']);
    const observation = directory === synthetic.directory ? await unchanged(directory, beforeState, beforeEvidence, f.evidence) : { ledger: (await readFile(statePath(directory))).equals(beforeState), evidence: true, cleanIndex: git(directory, 'diff', '--cached', '--name-status').length === 0, head: git(directory, 'rev-parse', 'HEAD').toString('utf8').trim() };
    observation.indexBytesExact = indexBefore.equals(await readFile(join(directory, '.git/index')));
    observation.refsExact = refsBefore.equals(git(directory, 'for-each-ref', '--format=%(refname) %(objectname)'));
    const checks = { expectedStatus: specification.success ? receipt.status === 0 : receipt.status !== 0, noSignal: receipt.signal === null, message: specification.success ? receipt.stdout === 'Ledger checks passed.\n' : receipt.stderr.includes(specification.message), ledgerExact: observation.ledger, evidenceExact: observation.evidence, indexExact: observation.cleanIndex && observation.indexBytesExact, refsExact: observation.refsExact, headExact: headBefore === observation.head };
    cases.push({ id: specification.id, expected: specification, receipt, observation, checks, passed: Object.values(checks).every(Boolean) });
  }
  await writeFile(statePath(synthetic.directory), encode(empty())); await writeFile(join(synthetic.directory, f.evidence), f.payload);
  const open = await command(synthetic.directory, ['open', '45', '2']), start = await command(synthetic.directory, ['start', 'synthetic-mutation']), advance = await command(synthetic.directory, ['advance', 'remember', f.evidence]), close = await command(synthetic.directory, ['close', 'Synthetic fixture completed', '-', '-']);
  const mutationState = JSON.parse(await readFile(statePath(synthetic.directory)));
  const reopen = await command(synthetic.directory, ['open', '45', '2']);
  const beforeWrong = await readFile(statePath(synthetic.directory)); const wrong = await command(synthetic.directory, ['advance', 'learn', f.evidence]);
  const wrongExact = beforeWrong.equals(await readFile(statePath(synthetic.directory)));
  const lockPath = join(synthetic.directory, '.git/promptdeck-rsi.lock'); await writeFile(lockPath, 'synthetic occupied lock\n');
  const beforeLock = await readFile(statePath(synthetic.directory)); const locked = await command(synthetic.directory, ['open', '45', '2']);
  const lockExact = beforeLock.equals(await readFile(statePath(synthetic.directory))); const ownLockRetained = await exists(lockPath); await rm(lockPath);
  const mutationControls = [
    { id: 'open-start-advance-close', receipts: [open, start, advance, close], passed: [open, start, advance, close].every(r => r.status === 0) && mutationState.active?.checkpoints.length === 1 && mutationState.sessions[0].closedAt && mutationState.active.checkpoints[0].sha256 === hash(f.payload) },
    { id: 'wrong-phase-preserves-ledger', receipt: wrong, passed: reopen.status === 0 && wrong.status !== 0 && wrong.stderr.includes('Expected phase: observe') && wrongExact },
    { id: 'occupied-lock-preserves-ledger', receipt: locked, passed: locked.status !== 0 && locked.stderr.includes('Ledger is locked') && lockExact && ownLockRetained }
  ];
  const report = { revision, source, evidenceType: 'synthetic fixed ledger verification correctness, Git and temporary files only', node: process.version, git: git(root, '--version').toString('utf8').trim(), runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))), scenariosSha256: hash(scenarioBytes), scriptSha256: healthy.scriptSha256, historicalRevision: contract.healthyRevision, historicalStateSha256: hash(historical), checkpoints: count, binaryFixtureSha256: hash(f.payload), cases, mutationControls, passed: cases.filter(r => r.passed).length + mutationControls.filter(r => r.passed).length, total: cases.length + mutationControls.length };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, failures: [...cases, ...mutationControls].filter(r => !r.passed) }, null, 2));
}
async function measure(baselineArg, baselineRevision, candidateArg, candidateRevision, output, scheduling) {
  if (!output || scheduling !== 'dedicated') throw Error('Dedicated timing-window authorization required');
  for (const [source, revision] of [[baselineArg, baselineRevision], [candidateArg, candidateRevision]]) {
    if (!(await readFile(join(resolve(source), 'scripts/product-rsi.mjs'))).equals(git(root, 'show', revision + ':scripts/product-rsi.mjs'))) throw Error('Timed checker source does not match declared committed revision');
  }
  const state = git(root, 'show', contract.healthyRevision + ':.product/rsi/state.json');
  const gitDirectory = resolve(root, git(root, 'rev-parse', '--git-dir').toString('utf8').trim());
  const roots = { baseline: await scriptRoot('baseline-timing', resolve(baselineArg), state, gitDirectory), candidate: await scriptRoot('candidate-timing', resolve(candidateArg), state, gitDirectory) };
  const samples = [];
  for (const [pairIndex, order] of contract.performance.orders.entries()) for (const variant of order) {
    const receipt = await command(roots[variant].directory, ['check'], true);
    samples.push({ pair: pairIndex + 1, variant, receipt, passed: receipt.status === 0 && receipt.signal === null && receipt.stdout === 'Ledger checks passed.\n' });
  }
  const baselineMedian = median(samples.filter(r => r.variant === 'baseline').map(r => r.receipt.seconds)), candidateMedian = median(samples.filter(r => r.variant === 'candidate').map(r => r.receipt.seconds)), reduction = 1 - candidateMedian / baselineMedian;
  const checks = { allHealthy: samples.every(r => r.passed), fourPairs: samples.length === 8, minimumReduction: reduction >= contract.performance.minimumMedianReduction, baselineLedgerExact: (await readFile(statePath(roots.baseline.directory))).equals(state), candidateLedgerExact: (await readFile(statePath(roots.candidate.directory))).equals(state) };
  const report = { baselineRevision, candidateRevision, scheduling, measuredAt: new Date().toISOString(), platform: platform(), arch: arch(), node: process.version, loadAverageAtEnd: loadavg(), evidenceType: 'four paired fixed wall-clock ledger checks in declared dedicated window', historicalRevision: contract.healthyRevision, stateSha256: hash(state), baselineScriptSha256: roots.baseline.scriptSha256, candidateScriptSha256: roots.candidate.scriptSha256, runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))), scenariosSha256: hash(scenarioBytes), samples, baselineMedianSeconds: baselineMedian, candidateMedianSeconds: candidateMedian, reduction, checks, passed: Object.values(checks).every(Boolean) };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ baselineMedian, candidateMedian, reduction, checks }, null, 2));
}
try {
  if (mode === 'correctness') await correctness(...args);
  else if (mode === 'performance') await measure(...args);
  else throw Error('Choose correctness or performance');
} finally { for (const child of children) child.kill('SIGKILL'); await rm(temporary, { recursive: true, force: true }); }
