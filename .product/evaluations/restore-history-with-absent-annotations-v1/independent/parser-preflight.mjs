// Offline pure parser only: no browser, background worker or product CLI.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { build, stop } from 'esbuild';
const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('EXACT_ACCEPTED_SOURCE FULL_REVISION NEW_OUTPUT required');
const source = await fs.realpath(sourceArg);
const fixture = JSON.parse(await fs.readFile(new URL('./fixture.json', import.meta.url)));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { kind: 'offline-O96-exact-accepted-pure-parser', revision, source, sourceHashes: {}, cases: [], browserLaunches: 0, productCliLaunches: 0 };
try {
  const bundle = await build({
    absWorkingDir: source,
    stdin: { contents: 'export {parseBackupFile} from "./src/shared/backup/parseBackup.ts"; export {validateBackup} from "./src/shared/backup/validateBackup.ts";', resolveDir: source, loader: 'ts' },
    platform: 'node', format: 'esm', bundle: true, write: false, metafile: true, logLevel: 'silent'
  });
  for (const name of Object.keys(bundle.metafile.inputs).filter(name => name !== '<stdin>')) {
    assert(name.startsWith('src/'));
    const actual = await fs.readFile(path.join(source, name));
    const committed = execFileSync('git', ['show', revision + ':' + name]);
    assert(actual.equals(committed), name);
    report.sourceHashes[name] = sha(actual);
  }
  const api = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
  const parsed = await api.parseBackupFile(new File([JSON.stringify(fixture.backup)], fixture.fileName));
  const validation = api.validateBackup(parsed);
  assert.equal(validation.ok, true);
  assert.deepEqual(validation.backup.data.prompts, fixture.backup.data.prompts);
  const ancestor = validation.backup.data.prompts[0].versions[0];
  assert.equal(Object.hasOwn(ancestor, 'changelog'), false);
  assert.equal(Object.hasOwn(ancestor, 'createdBy'), false);
  report.cases.push({ id: 'exact-two-version-both-annotations-absent-preview-input', pass: true });
  await assert.rejects(api.parseBackupFile(new File(['{broken'], 'bad.json')));
  report.cases.push({ id: 'malformed-file-rejected', pass: true });
  const missingHistory = structuredClone(fixture.backup);
  missingHistory.data.prompts[0].versions = [];
  assert.equal(api.validateBackup(missingHistory).ok, false);
  report.cases.push({ id: 'missing-history-rejected', pass: true });
  report.bundleSha256 = sha(bundle.outputFiles[0].contents);
  report.passed = true;
} finally { stop(); }
await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ passed: report.passed, cases: report.cases.length, browserLaunches: 0, productCliLaunches: 0 }));
