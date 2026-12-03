import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import vm from 'node:vm';
import { build, stop } from 'esbuild';
import { navigationFixtures } from './fixtures.mjs';

const [sourceArgument, output] = process.argv.slice(2);
if (!sourceArgument || !output) throw new Error('SOURCE NEW_JSON required');
const source = await fs.realpath(path.resolve(sourceArgument));
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const revision = '8e145e9f0dad71d3bc6882f2d78aa9e435d81a50';
const backgroundSha = 'a11ae48e8e6d15eb60a6ff552eaca21c49dc1d4615fcb2e52aac5816c9f345ae';
const packagedBackgroundSha = 'daf0e99fe4ded1feef25769ecc0c3096806b9db034f2ac6e2694a21b8b20e0e5';
const rawSha = 'e1f6b00a7c0caa49b9a9824082f186de3cc02c4bf1706d4cb284a73382456f47';
const scenarioSha = 'f5de148e366045292c5e20a76aa27beaa47629717768de5bb9d7b90efa435ed5';
const MAX_WALL_MS = 90_000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { kind: 'synthetic-offline-manager-fixture-preflight', revision,
  caps: { wallMs: MAX_WALL_MS, outputBytes: MAX_OUTPUT_BYTES }, cases: [], checks: {}, errors: [] };
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();
const requireCheck = (value, message) => { if (!value) throw new Error(message); };

async function run() {
  const rawBytes = await fs.readFile(new URL('../saved-draft-navigation-discovery-v1/first-raw.json', import.meta.url));
  const specBytes = await fs.readFile(new URL('../saved-draft-navigation-discovery-v1/scenarios.json', import.meta.url));
  requireCheck(sha(rawBytes) === rawSha && sha(specBytes) === scenarioSha, 'Frozen raw or scenarios changed');
  const raw = JSON.parse(rawBytes);
  const rejected = [];
  function collect(value) {
    if (!value || typeof value !== 'object') return;
    if (value.message?.type === 'PROMPTS_REPLACE_ALL' && value.reply?.ok === false) rejected.push(value);
    for (const child of Object.values(value)) collect(child);
  }
  collect(raw);
  requireCheck(rejected.length === 1, 'Expected exactly one frozen rejected replacement');
  const original = rejected[0].message;
  const expectedRejection = rejected[0].reply;
  const fixtures = navigationFixtures(JSON.parse(specBytes));
  const originalFromFixture = structuredClone(fixtures);
  for (const prompt of originalFromFixture) for (const version of prompt.versions) {
    delete version.changelog;
    delete version.createdBy;
  }
  requireCheck(equal(original, { type: 'PROMPTS_REPLACE_ALL', prompts: originalFromFixture }), 'Fixture changes exceed the two required version fields');
  const corrected = { ...original, prompts: fixtures };
  report.rawSha256 = sha(rawBytes);
  report.scenarioSha256 = sha(specBytes);
  report.originalRequestSha256 = sha(JSON.stringify(original));
  report.correctedRequestSha256 = sha(JSON.stringify(corrected));
  report.fixtureSha256 = sha(JSON.stringify(fixtures));
  report.fixtureGeneratorSha256 = sha(await fs.readFile(new URL('./fixtures.mjs', import.meta.url)));
  report.preflightSha256 = sha(await fs.readFile(new URL(import.meta.url)));
  report.browserRunnerSha256 = sha(await fs.readFile(new URL('../saved-draft-navigation-discovery-v1/run.mjs', import.meta.url)));

  const entry = 'src/background/index.ts';
  const entryBytes = await fs.readFile(path.join(source, entry));
  const packagedBytes = await fs.readFile(path.join(source, 'dist/background/index.js'));
  requireCheck(sha(entryBytes) === backgroundSha, 'Pinned O76 background source mismatch');
  requireCheck(sha(packagedBytes) === packagedBackgroundSha, 'Pinned O76 packaged background mismatch');
  report.backgroundSourceSha256 = sha(entryBytes);
  report.packagedBackgroundSha256 = sha(packagedBytes);
  const html = await fs.readFile(path.join(source, 'dist/src/options/index.html'), 'utf8');
  const asset = html.match(/src="([^"]+\.js)"/)[1];
  const optionsSha = sha(await fs.readFile(path.join(source, 'dist', asset.replace(/^\//, ''))));
  requireCheck(optionsSha === raw.optionsSha256, 'Pinned O76 options mismatch');
  report.optionsSha256 = optionsSha;
  const dependencies = new Map([
    [path.join(source, 'src/shared/storage/promptRepository.ts'), 'promptRepository'],
    [path.join(source, 'src/shared/settings/settingsService.ts'), 'settingsService']
  ]);
  const substituted = new Set();
  const bundled = await build({ absWorkingDir: source, entryPoints: [entry], bundle: true,
    platform: 'node', format: 'cjs', target: 'node18', write: false, metafile: true, logLevel: 'silent',
    plugins: [{ name: 'inert-persistence-only', setup(builder) {
      builder.onResolve({ filter: /(?:promptRepository|settingsService)$/ }, args => {
        const absolute = path.resolve(args.resolveDir, args.path + '.ts');
        const name = dependencies.get(absolute);
        requireCheck(Boolean(name), 'Unexpected persistence substitution');
        substituted.add(absolute);
        return { path: name, namespace: 'inert' };
      });
      builder.onLoad({ filter: /.*/, namespace: 'inert' }, args => ({
        contents: `export const ${args.path} = globalThis.__recorders.${args.path};`, loader: 'js'
      }));
    }}] });
  requireCheck(substituted.size === 2 && bundled.outputFiles.length === 1, 'Expected exactly two inert substitutions and one CJS module');
  requireCheck(bundled.outputFiles[0].contents.length <= MAX_OUTPUT_BYTES, 'Background bundle exceeds byte cap');
  report.sourceFiles = {};
  const inputs = new Set([...Object.keys(bundled.metafile.inputs).filter(name => !name.startsWith('inert:')),
    ...[...dependencies.keys()].map(name => path.relative(source, name))]);
  for (const name of inputs) {
    const local = path.relative(source, path.resolve(source, name));
    requireCheck(local.startsWith('src/') && !local.includes('..'), 'Unexpected source input');
    const actual = await fs.readFile(path.join(source, local));
    const committed = execFileSync('git', ['show', `${revision}:${local}`], {
      cwd: repository, maxBuffer: 1024 * 1024, timeout: 5000
    });
    requireCheck(actual.equals(committed), `Pinned source differs: ${local}`);
    report.sourceFiles[local] = sha(actual);
  }
  report.offlineBundleSha256 = sha(bundled.outputFiles[0].contents);
  report.substitutions = [...dependencies.values()];
  const calls = [];
  const recorder = dependency => new Proxy({}, { get: (_target, method) => async (...args) => {
    calls.push({ dependency, method, args: structuredClone(args) });
  }});
  const listeners = [];
  const module = { exports: {} };
  const sandbox = { module, exports: module.exports,
    __recorders: { promptRepository: recorder('promptRepository'), settingsService: recorder('settingsService') },
    chrome: { runtime: { onInstalled: { addListener: () => listeners.push('installed') },
      onMessage: { addListener: () => listeners.push('message') } },
      commands: { onCommand: { addListener: () => listeners.push('command') } } }
  };
  vm.runInNewContext(bundled.outputFiles[0].text, sandbox, { timeout: 1000 });
  requireCheck(typeof module.exports.handleMessage === 'function' && calls.length === 0, 'Background startup delegated persistence');
  report.listenerRegistrations = listeners;
  const missing = field => {
    const message = structuredClone(corrected);
    delete message.prompts[0].versions[0][field];
    return message;
  };
  for (const [name, message, accepts] of [
    ['frozen-original-rejected', original, false], ['complete-correction-delegates', corrected, true],
    ['missing-only-changelog', missing('changelog'), false], ['missing-only-createdBy', missing('createdBy'), false]
  ]) {
    calls.length = 0;
    const response = structuredClone(await module.exports.handleMessage(structuredClone(message)));
    const checks = accepts ? {
      actualAccepted: response.ok === true,
      exactSingleDelegate: calls.length === 1 && calls[0].dependency === 'promptRepository' &&
        calls[0].method === 'replaceAll' && equal(calls[0].args, [fixtures])
    } : { exactRejection: equal(response, expectedRejection), zeroDelegates: calls.length === 0 };
    const result = { name, requestSha256: sha(JSON.stringify(message)), response, calls: structuredClone(calls), checks };
    report.cases.push(result);
    requireCheck(Object.values(checks).every(Boolean), `Preflight failed: ${name}`);
  }
  report.checks.originalFaultDetected = true;
  report.checks.correctedExactlyOnce = true;
  report.checks.eachRequiredFieldIndependentlyChecked = true;
  report.checks.noDurableState = true;
}

let timer;
try {
  await Promise.race([run(), new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Offline preflight wall-time cap exceeded')), MAX_WALL_MS);
  })]);
  report.outcome = 'pass';
} catch (error) {
  report.outcome = 'fail-stop-before-browser';
  report.errors.push(error.message);
  process.exitCode = 1;
} finally {
  clearTimeout(timer);
  stop();
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  if (bytes.length > MAX_OUTPUT_BYTES) throw new Error('Preflight report exceeds byte cap');
  await fs.writeFile(output, bytes);
}
console.log(JSON.stringify({ outcome: report.outcome, cases: report.cases.length, output }));
