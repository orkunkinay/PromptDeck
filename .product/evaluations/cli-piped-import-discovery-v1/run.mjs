import { spawn, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT_JSON');
const source = resolve(sourceArg), bundle = join(source, 'bin/promptdeck.mjs');
const directory = await mkdtemp(join(tmpdir(), 'pd-import-pipe-discovery-'));
const children = new Set(), receipts = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const content = Buffer.from('Portable reuse Ω\r\nsecond line, exact ending');
const exists = path => access(path).then(() => true, () => false);
function start(library, args, input, piped = false) {
  const child = spawn(process.execPath, [bundle, ...args, '--library', library], { cwd: directory, env: { ...process.env, PROMPTDECK_LIBRARY: library, PROMPTDECK_HOME: join(directory, 'unused-home') }, stdio: ['pipe', 'pipe', 'pipe'] });
  children.add(child); const stdout = [], stderr = [], stdinErrors = [];
  const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
  child.stdout.on('data', b => stdout.push(b)); child.stderr.on('data', b => stderr.push(b)); child.stdin.on('error', e => stdinErrors.push(e.code || String(e)));
  if (!piped) child.stdin.end(input);
  const done = new Promise((resolveReceipt, reject) => {
    child.once('error', reject);
    child.once('close', (status, signal) => {
      clearTimeout(timer); children.delete(child); const r = { library, args, status, signal, stdoutHex: Buffer.concat(stdout).toString('hex'), stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8'), stdinErrors }; receipts.push(r); resolveReceipt(r);
    });
  });
  return { child, done };
}
const cli = (library, args, input) => start(library, args, input).done;
try {
  const sourceLibrary = join(directory, 'source.json'), fileTarget = join(directory, 'file-target.json'), pipeTarget = join(directory, 'pipe-target.json'), literalTarget = join(directory, 'literal-target.json');
  const backupPath = join(directory, 'owned-transfer.json');
  const added = await cli(sourceLibrary, ['add', '/portable-pipe-review', '--title', 'Portable pipe review', '--alias', 'portable-shortcut'], content);
  if (added.status !== 0) throw Error('Fixture add failed');
  const beforeBytes = await readFile(sourceLibrary), beforePayload = JSON.parse(beforeBytes);
  const exported = await cli(sourceLibrary, ['export', backupPath]);
  const fileImported = await cli(fileTarget, ['import', backupPath, '--mode', 'replace']);
  const fileReused = await cli(fileTarget, ['print', '/portable-shortcut', '--exact']);
  const backupBytes = await readFile(backupPath), backupPayload = JSON.parse(backupBytes), storedFileTarget = JSON.parse(await readFile(fileTarget, 'utf8'));
  const normal = { added, exported, fileImported, fileReused, backupPayload, storedFileTarget, checks: { allCommandsSuccessful: [added, exported, fileImported, fileReused].every(r => r.status === 0 && r.signal === null), backupRecordsExact: equal(backupPayload.data.prompts, beforePayload.prompts), fileReuseExact: fileReused.stdoutHex === content.toString('hex'), sourceBytesExact: beforeBytes.equals(await readFile(sourceLibrary)) } };
  const consumer = start(pipeTarget, ['import', '-', '--mode', 'replace'], undefined, true);
  const producer = start(sourceLibrary, ['export', '-']);
  producer.child.stdout.pipe(consumer.child.stdin);
  const [producerReceipt, consumerReceipt] = await Promise.all([producer.done, consumer.done]);
  const afterPipeExists = await exists(pipeTarget), pipeReuse = await cli(pipeTarget, ['print', '/portable-shortcut', '--exact']);
  const afterFailedReuseExists = await exists(pipeTarget);
  let pipedBackup; try { pipedBackup = JSON.parse(producerReceipt.stdout); } catch { pipedBackup = null; }
  const pipe = { producer: producerReceipt, consumer: consumerReceipt, pipeTargetExistsImmediatelyAfterImport: afterPipeExists, pipeReuse, pipeTargetExistsAfterExplicitReuse: afterFailedReuseExists, observations: { producerValidBackup: producerReceipt.status === 0 && pipedBackup?.kind === 'promptdeck.backup', pipeBackupDataMatchesFileBackup: equal(pipedBackup?.data, backupPayload.data), consumerSuccess: consumerReceipt.status === 0, sourceBytesExact: beforeBytes.equals(await readFile(sourceLibrary)), noDestinationBeforeExplicitReuse: !afterPipeExists } };
  const hyphenPath = join(directory, '-'); await writeFile(hyphenPath, backupBytes);
  const bareTarget = join(directory, 'bare-hyphen-target.json');
  const bare = await cli(bareTarget, ['import', '-', '--mode', 'replace'], Buffer.from('Unused stdin sentinel'));
  const explicit = await cli(literalTarget, ['import', './-', '--mode', 'replace']);
  const literalReused = await cli(literalTarget, ['print', '/portable-shortcut', '--exact']);
  const hyphen = { bare, explicit, literalReused, fileBytesSha256: hash(await readFile(hyphenPath)), observations: { bareReadsExistingFile: bare.status === 0, explicitPathSuccessful: explicit.status === 0 && literalReused.status === 0 && literalReused.stdoutHex === content.toString('hex'), hyphenFileUnchanged: backupBytes.equals(await readFile(hyphenPath)), sourceBytesExact: beforeBytes.equals(await readFile(sourceLibrary)) } };
  const paths = ['bin/promptdeck.mjs', 'src/cli/run.ts', 'src/cli/args.ts'];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(join(source, path))), ...(path.startsWith('src/') ? { trackedSourceExact: (await readFile(join(source, path))).equals(execFileSync('git', ['show', revision + ':' + path])) } : {}) })));
  const report = { revision, source, node: process.version, evidenceType: 'two synthetic packaged CLI transfer probes, no UI or terminal', runnerSha256: hash(await readFile(new URL(import.meta.url))), contentHex: content.toString('hex'), artifacts, normal, pipe, hyphen, receipts, limitations: ['The pipeline is producer stdout piped directly into consumer stdin through Node streams; an observation listener also records emitted bytes.', 'Printing into the missing destination after the failed import is an explicit follow-up action that may seed that library; immediate existence is measured first.', 'Import help currently promises a backup file and does not advertise stdin; this is an unsupported workflow observation, not a documented-contract regression.'] };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ normal: normal.checks, pipeline: pipe.observations, consumer: consumerReceipt, hyphen: hyphen.observations }, null, 2));
} finally { for (const child of children) child.kill('SIGKILL'); await rm(directory, { recursive: true, force: true }); }
