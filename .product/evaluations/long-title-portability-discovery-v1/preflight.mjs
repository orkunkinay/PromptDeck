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
const report = { kind: 'offline-exact-long-title-parser-validator-preflight', revision, optionsSha256: optionsHash,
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
  const parsed = await api.parseBackupFile(new File([JSON.stringify(fixture.backup)], 'synthetic-no-settings.json', { type: 'application/json' }));
  const good = api.validateBackup(parsed);
  assert.equal(good.ok, true);
  assert.equal(Object.hasOwn(parsed.data, 'settings'), false);
  assert.equal(good.backup.data.settings, undefined);
  report.normalizedSettingsOwnProperty = Object.hasOwn(good.backup.data, 'settings');
  report.normalizedSettingsValueIsUndefined = good.backup.data.settings === undefined;
  assert.deepEqual(good.backup.data.prompts, fixture.backup.data.prompts);
  report.titleConstruct = fixture.queries.map(({id, word}) => {
    const prompt = fixture.backup.data.prompts.find(p => p.id === id);
    const {title, ...other} = prompt;
    assert(!JSON.stringify(other).toLowerCase().includes(word.toLowerCase()));
    assert(!fixture.backup.data.prompts.filter(p => p.id !== id).some(p => JSON.stringify(p).toLowerCase().includes(word.toLowerCase())));
    assert.equal(prompt.versions.length, 2);
    assert.equal(prompt.defaultVersionId, 'v2');
    assert.deepEqual(prompt.versions.map(v => v.id), ['v1','v2']);
    const index = title.indexOf(word);
    assert(index >= 0);
    if (id === 'p93-a') assert(index >= 30 && title.length > 30);
    else assert(title.length <= 30);
    return {id, word, title, utf16Length: title.length, wordUtf16Index: index};
  });
  report.cases.push({ id: 'actual-json-parse-complete-two-version-titles-no-settings', pass: true });
  await assert.rejects(api.parseBackupFile(new File(['{broken'], 'malformed.json')));
  report.cases.push({ id: 'malformed-json-rejected-by-parser', pass: true });
  const damaged = structuredClone(fixture.backup);
  damaged.data.prompts[0].versions = [];
  const invalid = api.validateBackup(await api.parseBackupFile(new File([JSON.stringify(damaged)], 'bad-history.json')));
  assert.equal(invalid.ok, false);
  report.cases.push({ id: 'missing-history-rejected-by-validator', pass: true, errors: invalid.errors });
  await assert.rejects(api.parseBackupFile(new File([JSON.stringify(fixture.backup)], 'wrong-extension.txt')));
  report.cases.push({ id: 'wrong-file-extension-rejected', pass: true });
  report.bundleSha256 = hash(bundled.outputFiles[0].contents);
  report.passed = true;
} finally { stop(); }
await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ passed: report.passed, cases: report.cases.length, browserLaunches: 0 }));
