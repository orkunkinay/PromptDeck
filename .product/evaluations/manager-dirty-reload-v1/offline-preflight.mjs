import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { build, stop } from 'esbuild';
import { fixtures } from './probe.mjs';
import { savedEvolution } from './gates.mjs';

const [output] = process.argv.slice(2);
if (!output) throw Error('NEW_RECEIPT_JSON required');
const read = relative => fs.readFile(new URL(relative, import.meta.url));
const [policy, spec] = await Promise.all(['./protocol.json', './fixtures.json'].map(async file => JSON.parse(await read(file))));
const { revision, source, backgroundSha256 } = policy.sourcePin;
const archive = await fs.realpath(source);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(await fs.readFile(path.join(archive, 'dist/background/index.js'))), backgroundSha256);

const inert = new Map([
  ['src/shared/storage/promptRepository.ts', 'promptRepository'],
  ['src/shared/settings/settingsService.ts', 'settingsService']
]);
try {
  const substituted = new Set();
  const compiled = await build({ absWorkingDir: archive, entryPoints: ['src/background/index.ts'], bundle: true,
    write: false, metafile: true, platform: 'node', format: 'cjs', logLevel: 'silent', plugins: [{
      name: 'inert-recorders', setup(builder) {
        builder.onResolve({ filter: /(?:promptRepository|settingsService)$/ }, args => {
          const relative = path.relative(archive, path.resolve(args.resolveDir, args.path + '.ts'));
          assert.ok(inert.has(relative), 'Unexpected persistence substitution');
          substituted.add(relative);
          return { path: inert.get(relative), namespace: 'inert' };
        });
        builder.onLoad({ filter: /.*/, namespace: 'inert' }, args => ({
          contents: `export const ${args.path} = globalThis.${args.path};`, loader: 'js'
        }));
      }
    }] });
  assert.equal(substituted.size, inert.size);
  const names = [...Object.keys(compiled.metafile.inputs).filter(name => !name.startsWith('inert:')), ...substituted];
  const sourceHashes = Object.fromEntries(await Promise.all(names.map(async name => {
    assert.ok(name.startsWith('src/'));
    const bytes = await fs.readFile(path.join(archive, name));
    assert.deepEqual(bytes, execFileSync('git', ['show', `${revision}:${name}`], { timeout: 5000 }));
    return [name, sha(bytes)];
  })));

  const calls = [];
  const record = method => (...args) => {
    calls.push({ method, args: structuredClone(args) });
    return {};
  };
  const module = { exports: {} };
  vm.runInNewContext(compiled.outputFiles[0].text, { module, exports: module.exports,
    promptRepository: { replaceAll: record('replaceAll'), save: record('save') }, settingsService: {},
    chrome: { runtime: { onInstalled: { addListener() {} }, onMessage: { addListener() {} } }, commands: { onCommand: { addListener() {} } } }
  }, { timeout: 1000 });
  const receive = input => module.exports.handleMessage(structuredClone(input));

  const generated = fixtures(spec);
  const [target, other] = generated;
  const replacement = { type: 'PROMPTS_REPLACE_ALL', prompts: generated };
  assert.equal((await receive(replacement)).ok, true);
  assert.deepEqual(calls.splice(0), [{ method: 'replaceAll', args: [generated] }]);
  const malformed = structuredClone(replacement);
  delete malformed.prompts[0].versions[0].content;
  assert.equal((await receive(malformed)).ok, false);
  assert.equal(calls.length, 0);

  const prompt = { ...target, body: spec.draft };
  const options = { expectedPrompt: target, minorEdit: false, content: spec.draft, changelog: spec.note };
  const save = { type: 'PROMPTS_SAVE', prompt, ...options };
  assert.equal((await receive(save)).ok, true);
  assert.deepEqual(calls.splice(0), [{ method: 'save', args: [prompt, options] }]);
  assert.equal((await receive({ ...save, expectedPrompt: other })).ok, false);
  assert.equal(calls.length, 0);

  const date = '2026-12-03T05:34:00.000Z';
  const saved = { ...prompt, updatedAt: date, defaultVersionId: 'v3', versions: [
    ...target.versions.map(version => ({ ...version, isDefault: false })),
    { id: 'v3', promptId: target.id, label: 'Current default', content: spec.draft, changelog: spec.note,
      createdAt: date, createdBy: 'local user', isDefault: true }
  ] };
  assert.equal(savedEvolution(target, saved, spec), true);
  const changed = structuredClone(saved);
  changed.versions[0].content = 'ALTERED';
  assert.equal(savedEvolution(target, changed, spec), false);
  const receipt = { kind: 'Offline synthetic O101 fixture and history-oracle controls', revision, backgroundSha256,
    sourceHashes, fixtureSha256: sha(JSON.stringify(generated)), fixtureGeneratorSha256: sha(await read('./probe.mjs')),
    oracleSha256: sha(await read('./gates.mjs')), checks: { exactReplacementDelegatesOnce: true,
      malformedHistoryRefusedWithoutDelegate: true, guardedSaveDelegatesOnce: true, wrongOwnerRefusedWithoutDelegate: true,
      exactHistoryOracleAccepts: true, priorHistoryCorruptionOracleRejects: true }, actualBrowserOrPersistence: false };
  await fs.writeFile(output, JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
} finally {
  stop();
}
