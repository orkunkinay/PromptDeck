import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { build, stop } from 'esbuild';
const [source, revision, optionsHash, output] = process.argv.slice(2);
if (!output) throw new Error('EXACT_SOURCE REVISION OPTIONS_SHA NEW_JSON required');
const hash = b => createHash('sha256').update(b).digest('hex');
const specBytes = await fs.readFile(new URL('./fixture.json', import.meta.url));
const fixture = JSON.parse(specBytes);
const sourceRoot = path.resolve(source);
const html = await fs.readFile(path.join(sourceRoot, 'dist/src/options/index.html'), 'utf8');
const asset = html.match(/src="([^"]+\.js)"/)[1].replace(/^\//, '');
assert.equal(hash(await fs.readFile(path.join(sourceRoot, 'dist', asset))), optionsHash);
const report = { kind: 'offline-exact-backup-parser-validator-preflight', revision, optionsSha256: optionsHash,
  fixtureSha256: hash(specBytes), sourceHashes: {}, cases: [], browserLaunches: 0 };
try {
  const bundled = await build({ absWorkingDir: sourceRoot, stdin: {
    contents: 'export {parseBackupFile} from "./src/shared/backup/parseBackup.ts";export {validateBackup} from "./src/shared/backup/validateBackup.ts";',
    resolveDir: sourceRoot, loader: 'ts'
  }, bundle: true, platform: 'node', format: 'esm', write: false, metafile: true, logLevel: 'silent' });
  for (const input of Object.keys(bundled.metafile.inputs).filter(name => name !== '<stdin>')) {
    assert(input.startsWith('src/'));
    const actual = await fs.readFile(path.join(sourceRoot, input));
    const committed = execFileSync('git', ['show', `${revision}:${input}`]);
    assert(actual.equals(committed), `Exact source object mismatch: ${input}`);
    report.sourceHashes[input] = hash(actual);
  }
  const api = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].contents).toString('base64'));
  const parse = value => api.parseBackupFile(new File([JSON.stringify(value)], 'synthetic-independent.json', { type: 'application/json' }));
  for (const included of [false, true]) {
    const backup = structuredClone(fixture.backup);
    if (included) backup.data.settings = fixture.importedSettings;
    const parsed = await parse(backup);
    const good = api.validateBackup(parsed);
    assert.equal(good.ok, true);
    assert.deepEqual(good.backup.data.prompts, fixture.backup.data.prompts);
    assert.deepEqual(good.backup.data.settings, included ? { ...fixture.defaultSettings, ...fixture.importedSettings } : undefined);
    report.cases.push({ id: included ? 'included-settings-normalized-exact' : 'absent-settings-stays-undefined', pass: true });
  }
  const local = structuredClone(fixture.backup);
  local.data.prompts = fixture.beforePrompts;
  local.data.settings = fixture.beforeSettings;
  const validLocal = api.validateBackup(await parse(local));
  assert.equal(validLocal.ok, true);
  assert.deepEqual(validLocal.backup.data.prompts, fixture.beforePrompts);
  assert.deepEqual(validLocal.backup.data.settings, fixture.beforeSettings);
  report.cases.push({ id: 'local-history-settings-valid-exact', pass: true });
  const defaultsSource = await fs.readFile(path.join(sourceRoot, 'src/shared/settings/defaultSettings.ts'));
  assert(defaultsSource.equals(execFileSync('git', ['show', `${revision}:src/shared/settings/defaultSettings.ts`])));
  const defaultsBundle = await build({ absWorkingDir: sourceRoot, stdin: {
    contents: 'export {defaultSettings} from "./src/shared/settings/defaultSettings.ts";', resolveDir: sourceRoot, loader: 'ts'
  }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent' });
  const defaultsApi = await import('data:text/javascript;base64,' + Buffer.from(defaultsBundle.outputFiles[0].contents).toString('base64'));
  assert.deepEqual(defaultsApi.defaultSettings, fixture.defaultSettings);
  report.cases.push({ id: 'replace-defaults-exact-source', pass: true });
  report.bundleSha256 = hash(bundled.outputFiles[0].contents);
  report.passed = true;
} finally { stop(); }
await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ passed: report.passed, cases: report.cases.length, browserLaunches: 0 }));
