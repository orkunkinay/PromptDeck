// Authoring only until a separate release authorizes actual parser/handler execution.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { build, stop } from 'esbuild';
import { verifyRelease, sha } from '../popup-library-readiness-discovery-v1/preflight.mjs';

const [releasePath, output] = process.argv.slice(2);
if (!output) throw Error('RELEASE_JSON NEW_JSON required');
const release = await verifyRelease(JSON.parse(await fs.readFile(releasePath)));
const requestedSource = release.source;
release.source = await fs.realpath(requestedSource);
const fixtures = JSON.parse(await fs.readFile(new URL('./fixtures.json', import.meta.url)));
const report = { release, kind: 'Exact parser and inert persistence handler preflight', requestedSource, canonicalSource: release.source, cases: [], sourceHashes: {} };
function checkInputs(bundle) {
  for (const input of Object.keys(bundle.metafile.inputs)) {
    if (input === '<stdin>' || input.startsWith('inert:')) continue;
    const relative = path.relative(release.source, path.resolve(release.source, input));
    assert(relative.startsWith('src/') && !relative.includes('..'));
    const actual = execFileSync('git', ['show', `${release.revision}:${relative}`]);
    assert.equal(sha(actual), sha(execFileSync('cat', [path.join(release.source, relative)])));
    report.sourceHashes[relative] = sha(actual);
  }
}
try {
  const parser = await build({ absWorkingDir: release.source, stdin: {
    contents: 'export {parseBackupFile} from "./src/shared/backup/parseBackup.ts"; export {validateBackup} from "./src/shared/backup/validateBackup.ts";',
    resolveDir: release.source, loader: 'ts'
  }, bundle: true, platform: 'node', format: 'esm', write: false, metafile: true, logLevel: 'silent' });
  checkInputs(parser);
  const api = await import('data:text/javascript;base64,' + Buffer.from(parser.outputFiles[0].contents).toString('base64'));
  const dependencies = new Map([
    [path.join(release.source, 'src/shared/storage/promptRepository.ts'), 'promptRepository'],
    [path.join(release.source, 'src/shared/settings/settingsService.ts'), 'settingsService']
  ]);
  const substituted = new Set();
  const handler = await build({ absWorkingDir: release.source, entryPoints: ['src/background/index.ts'],
    bundle: true, platform: 'node', format: 'cjs', write: false, metafile: true, logLevel: 'silent',
    plugins: [{ name: 'inert-owned-persistence', setup(builder) {
      builder.onResolve({ filter: /(?:promptRepository|settingsService)$/ }, args => {
        const absolute = path.resolve(args.resolveDir, args.path + '.ts');
        const name = dependencies.get(absolute);
        assert(name, 'Unexpected substitution');
        substituted.add(absolute);
        return { path: name, namespace: 'inert' };
      });
      builder.onLoad({ filter: /.*/, namespace: 'inert' }, args => ({
        contents: `export const ${args.path} = globalThis.recorders.${args.path};`, loader: 'js'
      }));
    } }] });
  assert.equal(substituted.size, 2);
  report.inertSubstitutions = [...substituted];
  checkInputs(handler);
  for (const input of dependencies.keys()) {
    const relative = path.relative(release.source, input);
    const bytes = await fs.readFile(input);
    assert(bytes.equals(execFileSync('git', ['show', `${release.revision}:${relative}`])));
    report.sourceHashes[relative] = sha(bytes);
  }
  const calls = [];
  const recorder = dependency => new Proxy({}, { get: (_, method) => async (...args) => {
    calls.push({ dependency, method, args: structuredClone(args) });
  } });
  const module = { exports: {} };
  const ignore = { addListener() {} };
  vm.runInNewContext(handler.outputFiles[0].text, {
    module, exports: module.exports,
    recorders: { promptRepository: recorder('promptRepository'), settingsService: recorder('settingsService') },
    chrome: { runtime: { onInstalled: ignore, onMessage: ignore }, commands: { onCommand: ignore } }
  }, { timeout: 1000 });
  assert.equal(calls.length, 0);
  for (const fixture of fixtures.cases) {
    const bytes = await fs.readFile(new URL(fixture.file, import.meta.url));
    assert.equal(sha(bytes), fixture.sha256);
    const parsed = await api.parseBackupFile(new File([bytes], fixture.file, { type: 'application/json' }));
    const validation = api.validateBackup(parsed);
    calls.length = 0;
    const prompts = validation.ok ? validation.backup.data.prompts : parsed.data.prompts;
    const response = structuredClone(await module.exports.handleMessage({ type: 'PROMPTS_REPLACE_ALL', prompts }));
    const delegates = structuredClone(calls);
    if (!fixture.missingField) {
      assert(validation.ok && response.ok === true);
      assert.deepEqual(delegates, [{ dependency: 'promptRepository', method: 'replaceAll', args: [prompts] }]);
    }
    report.cases.push({ id: fixture.id, fileSha256: sha(bytes), parsed, validation, response, delegates });
  }
  report.noDurablePersistence = true;
  report.parserBundleSha256 = sha(parser.outputFiles[0].contents);
  report.handlerBundleSha256 = sha(handler.outputFiles[0].contents);
} catch (error) {
  report.error = String(error.stack ?? error);
  process.exitCode = 1;
} finally {
  stop();
}
await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
