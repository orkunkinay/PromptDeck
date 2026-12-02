import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, writeFile, readdir, stat, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import { build } from 'esbuild';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT_JSON');
const source = resolve(sourceArg), bundle = join(source, 'bin/promptdeck.mjs');
const temporary = await mkdtemp(join(tmpdir(), 'pd-read-preview-independent-'));
const children = new Set(), receipts = [], results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const marker = 'INDEPENDENT-DRYRUN-BODY-Ω-NOT-CLI-OUTPUT';
const exists = path => stat(path).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
async function tree(directory, prefix = '') {
  if (!(await exists(directory))) return [];
  const entries = (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
  const rows = [];
  for (const entry of entries) {
    const file = join(directory, entry.name), path = join(prefix, entry.name);
    rows.push({ path, directory: entry.isDirectory(), ...(entry.isFile() ? { sha256: hash(await readFile(file)) } : {}) });
    if (entry.isDirectory()) rows.push(...await tree(file, path));
  }
  return rows;
}
function cli(library, args) {
  const child = spawn(process.execPath, [bundle, ...args, '--library', library], { cwd: temporary, env: { ...process.env, PROMPTDECK_LIBRARY: library, PROMPTDECK_HOME: join(temporary, 'unused-home') }, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child); const stdout = [], stderr = [], timer = setTimeout(() => child.kill('SIGKILL'), 15000);
  child.stdout.on('data', b => stdout.push(b)); child.stderr.on('data', b => stderr.push(b));
  return new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', (status, signal) => { clearTimeout(timer); children.delete(child); const r = { args, library, status, signal, stdout: Buffer.concat(stdout).toString('utf8'), stdoutHex: Buffer.concat(stdout).toString('hex'), stderr: Buffer.concat(stderr).toString('utf8') }; receipts.push(r); done(r); });
  });
}
const authoredVersions = versions => versions?.map(({ id, promptId, label, content, changelog, createdBy, isDefault }) => ({ id, promptId, label, content, changelog, createdBy, isDefault }));
const noBodyLeak = result => !(result.stdout + result.stderr).includes(marker);
const parse = receipt => { try { return JSON.parse(receipt.stdout); } catch { return null; } };
try {
  const built = await build({ stdin: { contents: 'export { PromptLibrary } from "./src/core/library.ts"; export { seedPrompts } from "./src/shared/seedPrompts.ts"; export { createBackup } from "./src/shared/backup/index.ts";', resolveDir: source, sourcefile: 'independent-public-core.ts' }, bundle: true, write: false, format: 'cjs', platform: 'node' });
  const modulePath = join(temporary, 'public-core.cjs'); await writeFile(modulePath, built.outputFiles[0].text);
  const { PromptLibrary, seedPrompts, createBackup } = createRequire(modulePath)(modulePath);
  const own = { ...seedPrompts[0], id: 'independent-preview-item', command: '/independent-preview-item', title: 'Independent preview', description: 'Read-only preview fixture', aliases: ['/independent-preview-alias'], tags: [], variants: [], variables: {}, body: marker, defaultVersionId: 'v1', versions: [{ ...seedPrompts[0].versions[0], id: 'v1', promptId: 'independent-preview-item', content: marker, isDefault: true }] };
  const seedlessBackup = createBackup([own]);
  const seedlessRoot = join(temporary, 'absent-seedless'), seedlessPath = join(seedlessRoot, 'nested', 'core.json');
  const seedlessBefore = await tree(seedlessRoot), core = new PromptLibrary({ path: seedlessPath, seed: false });
  const seedlessPlan = core.planImport(seedlessBackup), seedlessAfter = await tree(seedlessRoot);
  const seedlessAppliedPath = join(temporary, 'seedless-applied', 'nested', 'core.json'), appliedCore = new PromptLibrary({ path: seedlessAppliedPath, seed: false });
  const seedlessApply = appliedCore.importBackup(seedlessBackup, 'merge-safe');
  const seedlessStored = JSON.parse(await readFile(seedlessAppliedPath, 'utf8')), resolved = appliedCore.resolve('/independent-preview-alias');
  const seedlessChecks = { noPreviewTree: equal(seedlessBefore, seedlessAfter) && seedlessAfter.length === 0 && !(await exists(seedlessRoot)), countsExact: seedlessPlan.plan.summary.promptCount === 1 && seedlessPlan.plan.summary.newPromptCount === 1 && seedlessPlan.plan.summary.unchangedPromptCount === 0 && seedlessPlan.plan.summary.conflictCount === 0, applyCountsExact: seedlessApply.importedPromptCount === 1 && seedlessApply.skippedConflictCount === 0 && seedlessApply.mergedPromptCount === 0, seedlessExactlyOne: seedlessStored.prompts.length === 1 && seedlessStored.prompts[0].id === own.id && seedlessStored.prompts[0].versions[0].content === marker && resolved?.resolved.content === marker };
  results.push({ id: 'public-core-seedless-plan-and-apply', beforeTree: seedlessBefore, afterTree: seedlessAfter, summary: seedlessPlan.plan.summary, apply: { importedPromptCount: seedlessApply.importedPromptCount, skippedConflictCount: seedlessApply.skippedConflictCount, mergedPromptCount: seedlessApply.mergedPromptCount }, stored: seedlessStored, checks: seedlessChecks, passed: Object.values(seedlessChecks).every(Boolean) });
  const unchanged = seedPrompts.find(p => p.command === '/blog-evolution') ?? seedPrompts[1];
  const originalConflict = seedPrompts.find(p => p.id !== unchanged.id) ?? seedPrompts[0];
  const changed = { ...originalConflict, body: marker + '-CONFLICT', versions: originalConflict.versions.map(v => ({ ...v, content: marker + '-CONFLICT' })) };
  const defaultBackup = createBackup([unchanged, changed, own]), backupPath = join(temporary, 'independent-backup.json'); await writeFile(backupPath, JSON.stringify(defaultBackup));
  const previewRoot = join(temporary, 'absent-default'), previewPath = join(previewRoot, 'deep', 'not-created', 'library.json');
  const beforePreview = await tree(previewRoot);
  const jsonPreview = await cli(previewPath, ['import', backupPath, '--dry-run', '--mode', 'merge-safe', '--json']);
  const textPreview = await cli(previewPath, ['import', backupPath, '--dry-run', '--mode', 'merge-safe']);
  const repeatPreview = await cli(previewPath, ['import', backupPath, '--dry-run', '--mode', 'merge-safe', '--json']);
  const summary = parse(jsonPreview), repeatSummary = parse(repeatPreview), afterPreview = await tree(previewRoot);
  const appliedPath = join(temporary, 'default-applied', 'deep', 'library.json');
  const imported = await cli(appliedPath, ['import', backupPath, '--mode', 'merge-safe']);
  const applied = JSON.parse(await readFile(appliedPath, 'utf8')), reuse = await cli(appliedPath, ['print', '/independent-preview-alias', '--exact']);
  const unchangedStored = applied.prompts.find(p => p.id === unchanged.id), conflictStored = applied.prompts.find(p => p.id === originalConflict.id);
  const expectedCounts = summary?.promptCount === 3 && summary?.newPromptCount === 1 && summary?.unchangedPromptCount === 1 && summary?.conflictCount === 1 && summary?.mergedPromptCount === 0;
  const defaultChecks = { previewsSuccessful: [jsonPreview, textPreview, repeatPreview].every(r => r.status === 0 && r.signal === null), countsExact: expectedCounts, textCounts: /new:\s+1\b/.test(textPreview.stdout) && /unchanged:\s+1\b/.test(textPreview.stdout) && /conflicts:\s+1\b/.test(textPreview.stdout), repeatSummaryExact: equal(summary, repeatSummary), noPreviewTree: equal(beforePreview, afterPreview) && afterPreview.length === 0 && !(await exists(previewRoot)), noBodyLeak: [jsonPreview, textPreview, repeatPreview].every(noBodyLeak), applyCountsExact: imported.status === 0 && /1 added, 0 merged, 0 replaced, 1 skipped/.test(imported.stderr), seededHistoryExact: applied.prompts.length === seedPrompts.length + 1 && equal(authoredVersions(unchangedStored?.versions), authoredVersions(unchanged.versions)) && equal(authoredVersions(conflictStored?.versions), authoredVersions(originalConflict.versions)), newReuseExact: reuse.status === 0 && reuse.stdout === marker };
  results.push({ id: 'default-seeded-conflict-preview-and-apply', unchangedSeed: unchanged.id, conflictSeed: originalConflict.id, beforeTree: beforePreview, afterTree: afterPreview, jsonPreview, textPreview, repeatPreview, summary, imported, applied, reuse, checks: defaultChecks, passed: Object.values(defaultChecks).every(Boolean) });
  for (const kind of ['malformed', 'directory']) {
    const root = join(temporary, 'existing-' + kind); await mkdir(root);
    const library = join(root, 'library.json');
    if (kind === 'malformed') await writeFile(library, '{ invalid syntax');
    else { await mkdir(library); await writeFile(join(library, 'retain.txt'), 'Independent directory sentinel'); }
    const before = await tree(root), receipt = await cli(library, ['import', backupPath, '--dry-run', '--json']), after = await tree(root);
    const checks = { rejectedRead: receipt.status !== 0 && receipt.signal === null && receipt.stderr.length > 0, exactTree: equal(before, after), noBodyLeak: noBodyLeak(receipt), noSuccessfulSummary: !parse(receipt) };
    results.push({ id: kind === 'malformed' ? 'existing-malformed-library' : 'directory-as-library-read-error', beforeTree: before, afterTree: after, receipt, checks, passed: Object.values(checks).every(Boolean) });
  }
  const paths = ['bin/promptdeck.mjs', 'src/core/library.ts', 'src/core/fileStore.ts', 'src/cli/run.ts'];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(join(source, path))) })));
  const report = { revision, source, node: process.version, evidenceType: 'synthetic actual public core and packaged CLI independent import preview', runnerSha256: hash(await readFile(new URL(import.meta.url))), scenariosSha256: hash(await readFile(new URL('./scenarios.json', import.meta.url))), publicCoreBundleSha256: hash(built.outputFiles[0].contents), artifacts, fixture: { own, backup: defaultBackup }, receipts, passed: results.filter(r => r.passed).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { for (const child of children) child.kill('SIGKILL'); await rm(temporary, { recursive: true, force: true }); }
