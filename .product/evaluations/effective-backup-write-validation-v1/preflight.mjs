// Source-only execution is separately released; this file is prospective preparation.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { build, stop } from 'esbuild';
import { released } from './release.mjs';
import { sha } from '../popup-library-readiness-discovery-v1/preflight.mjs';
import { expectedOutgoing, refusal } from '../backup-validation-refusal-discovery-v1/gates.mjs';
const [releasePath, output] = process.argv.slice(2);
if (!output) throw Error('RELEASE_JSON NEW_JSON required');
const release = await released(releasePath, 'offline');
release.source = await fs.realpath(release.source);
const fixtures = JSON.parse(await fs.readFile(new URL('./fixtures.json', import.meta.url)));
const report = { kind: 'Matched effective backup parser/plan/worker authority preflight', release, sourceHashes: {}, cases: [], errors: [] };
const reserved = await fs.open(output, 'wx', 0o600); await reserved.close();
function checkInputs(bundle) {
  for (const name of Object.keys(bundle.metafile.inputs)) {
    if (name === '<stdin>' || name.startsWith('inert:')) continue;
    const relative = path.relative(release.source, path.resolve(release.source, name));
    assert(relative.startsWith('src/') && !relative.includes('..'));
    const actual = execFileSync('git', ['show', `${release.revision}:${relative}`], { maxBuffer: 1024 * 1024, timeout: 5000 });
    assert.equal(sha(actual), sha(execFileSync('cat', [path.join(release.source, relative)], { maxBuffer: 1024 * 1024, timeout: 5000 })));
    report.sourceHashes[relative] = sha(actual);
  }
}
try {
  const parsedBundle = await build({ absWorkingDir: release.source, stdin: { contents:
    'export {parseBackupFile} from "./src/shared/backup/parseBackup.ts"; export {validateBackup} from "./src/shared/backup/validateBackup.ts"; export {createImportPlan,applyImportPlanToState} from "./src/shared/backup/importPlan.ts";',
    loader: 'ts', resolveDir: release.source }, bundle: true, format: 'esm', platform: 'node', write: false, metafile: true, logLevel: 'silent' });
  checkInputs(parsedBundle);
  const api = await import('data:text/javascript;base64,' + Buffer.from(parsedBundle.outputFiles[0].contents).toString('base64'));
  const dependencies = new Map([
    [path.join(release.source, 'src/shared/storage/promptRepository.ts'), 'promptRepository'],
    [path.join(release.source, 'src/shared/settings/settingsService.ts'), 'settingsService']
  ]), substitutions = new Set();
  const bundle = await build({ absWorkingDir: release.source, entryPoints: ['src/background/index.ts'], bundle: true,
    format: 'cjs', platform: 'node', write: false, metafile: true, logLevel: 'silent', plugins: [{ name: 'inert-persistence-only', setup(builder) {
      builder.onResolve({ filter: /(?:promptRepository|settingsService)$/ }, args => {
        const absolute = path.resolve(args.resolveDir, args.path + '.ts'), name = dependencies.get(absolute);
        assert(name); substitutions.add(absolute); return { path: name, namespace: 'inert' };
      });
      builder.onLoad({ filter: /.*/, namespace: 'inert' }, args => ({ loader: 'js', contents: `export const ${args.path}=globalThis.recorders.${args.path};` }));
    } }] });
  assert.equal(substitutions.size, 2); checkInputs(bundle);
  for (const input of dependencies.keys()) {
    const relative = path.relative(release.source, input);
    const committed = execFileSync('git', ['show', `${release.revision}:${relative}`], { maxBuffer: 1024 * 1024, timeout: 5000 });
    assert.equal(sha(committed), sha(await fs.readFile(input))); report.sourceHashes[relative] = sha(committed);
  }
  const calls = [], module = { exports: {} }, ignore = { addListener() {} };
  const recorder = dependency => new Proxy({}, { get: (_, method) => async (...args) => calls.push({ dependency, method, args: structuredClone(args) }) });
  vm.runInNewContext(bundle.outputFiles[0].text, { module, exports: module.exports,
    recorders: { promptRepository: recorder('promptRepository'), settingsService: recorder('settingsService') },
    chrome: { runtime: { onInstalled: ignore, onMessage: ignore }, commands: { onCommand: ignore } } }, { timeout: 1000 });
  assert.equal(calls.length, 0);
  const parsedFiles = {};
  for (const [name, expected] of Object.entries(fixtures.files)) {
    const bytes = await fs.readFile(new URL(name, import.meta.url)); assert.equal(sha(bytes), expected);
    const parsed = await api.parseBackupFile(new File([bytes], name, { type: 'application/json' }));
    const validation = api.validateBackup(parsed); assert.equal(validation.ok, true);
    parsedFiles[name] = validation.backup;
  }
  for (const arm of fixtures.cases) {
    const plan = api.createImportPlan([fixtures.incumbent], fixtures.settings, parsedFiles[arm.file]);
    const effective = api.applyImportPlanToState(plan, arm.mode); assert.deepEqual(effective.prompts, expectedOutgoing(fixtures, arm));
    calls.length = 0;
    const response = structuredClone(await module.exports.handleMessage({ type: 'PROMPTS_REPLACE_ALL', prompts: effective.prompts, expectedPrompts: [fixtures.incumbent] }));
    if (arm.outcome === 'refusal') { assert.deepEqual(response, { ok: false, error: refusal }); assert.equal(calls.length, 0); }
    else { assert.equal(response.ok, true); assert.deepEqual(calls, [{ dependency: 'promptRepository', method: 'replaceAll', args: [effective.prompts, [fixtures.incumbent]] }]); }
    report.cases.push({ id: arm.id, summary: plan.summary, effective: effective.prompts, response, delegates: structuredClone(calls) });
  }
  for (const omitContent of [false, true]) {
    const complete = structuredClone(fixtures.invalidNew); complete.versions[0].changelog = 'A real text note';
    if (omitContent) delete complete.versions[0].content;
    calls.length = 0;
    const response = structuredClone(await module.exports.handleMessage({ type: 'PROMPTS_REPLACE_ALL', prompts: [fixtures.incumbent, complete] }));
    assert.equal(response.ok, !omitContent); assert.equal(calls.length, omitContent ? 0 : 1);
    report.cases.push({ id: omitContent ? 'negative-missing-content' : 'positive-corrected-note', response, delegates: structuredClone(calls) });
  }
  report.outcome = 'pass';
} catch (error) { report.outcome = 'inconclusive-stop-before-browser'; report.errors.push(String(error.stack ?? error)); process.exitCode = 1; }
finally {
  stop(); const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > 4 * 1024 * 1024) throw Error('Preflight raw cap');
  await fs.writeFile(output, bytes);
}
console.log(JSON.stringify({ outcome: report.outcome, cases: report.cases.length, output }));
