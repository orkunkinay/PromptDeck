import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, lstatSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const binary = resolve(source, 'bin/promptdeck.mjs');
const scenarios = JSON.parse(readFileSync(resolve(here, 'scenarios.json')));
const root = mkdtempSync('/tmp/pd054-independent-');
const results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const row = library => library.prompts.find(prompt => prompt.command === '/independent-empty');
function tree(directory, prefix = '') {
  return readdirSync(resolve(directory, prefix), { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(entry => {
      const local = prefix ? prefix + '/' + entry.name : entry.name;
      const filename = resolve(directory, local), metadata = lstatSync(filename, { bigint: true });
      const item = { path: local, mode: Number(metadata.mode & 0o777n), inode: String(metadata.ino), mtimeNs: String(metadata.mtimeNs) };
      if (entry.isDirectory()) return [{ ...item, type: 'directory' }, ...tree(directory, local)];
      return [{ ...item, type: entry.isSymbolicLink() ? 'symlink' : 'file', sha256: entry.isFile() ? hash(readFileSync(filename)) : undefined }];
    });
}
function setup(name, absent = false) {
  const directory = resolve(root, name);
  mkdirSync(directory, { mode: 0o700 });
  const library = absent ? resolve(directory, 'future', 'library.json') : resolve(directory, 'library.json');
  const env = { ...process.env, PROMPTDECK_LIBRARY: library, TMPDIR: directory, EDITOR: '/usr/bin/false', VISUAL: '/usr/bin/false' };
  const cli = args => {
    const run = spawnSync(process.execPath, [binary, ...args, '--library', library], {
      env, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 10000
    });
    return { args, status: run.status, signal: run.signal, stdout: run.stdout, stderr: run.stderr, error: run.error?.message };
  };
  return { directory, library, cli };
}
function seed(context) {
  const receipt = context.cli(['add', '/independent-empty', '--title', 'Independent original', '--alias', '/independent-alias', '--desc', 'Description to clear', '--tags', 'stable', '--content', 'BODY TO CLEAR\n']);
  if (receipt.status !== 0) throw Error('Independent empty-edit fixture setup failed');
  return receipt;
}
function observe(context, args) {
  const beforeBytes = existsSync(context.library) ? readFileSync(context.library) : undefined;
  const beforeTree = tree(context.directory);
  const receipt = context.cli(args);
  const afterBytes = existsSync(context.library) ? readFileSync(context.library) : undefined;
  const afterTree = tree(context.directory);
  return { receipt, before: beforeBytes ? JSON.parse(beforeBytes) : undefined,
    after: afterBytes ? JSON.parse(afterBytes) : undefined,
    beforeTree, afterTree,
    exactBytesOrAbsence: beforeBytes ? Boolean(afterBytes && beforeBytes.equals(afterBytes)) : afterBytes === undefined,
    exactTree: isDeepStrictEqual(beforeTree, afterTree),
    hashes: { before: beforeBytes ? hash(beforeBytes) : undefined, after: afterBytes ? hash(afterBytes) : undefined } };
}
function guidance(receipt) {
  return /no.*(change|edit)|nothing.*(change|edit)|without.*(change|edit)|supply|provide/i.test(receipt.stderr)
    && /--title|--content|--file|--edit/.test(receipt.stderr)
    && !/Updated\s/.test(receipt.stderr);
}
const record = (id, checks, observations) => results.push({ id, checks, pass: Object.values(checks).every(Boolean), observations });
let report;
try {
  {
    const context = setup('exact-lookups');
    const seedReceipt = seed(context);
    const observations = scenarios.exactLookups.map(args => observe(context, args));
    record('alias-id-and-modifier-only-observational', {
      allStatusesSuccessful: observations.every(item => item.receipt.status === 0),
      allActionableNoChangeReceipts: observations.every(item => guidance(item.receipt)),
      exactLibraryBytes: observations.every(item => item.exactBytesOrAbsence),
      exactFilesystemTree: observations.every(item => item.exactTree),
      completeAuthoredHistorySettings: observations.every(item => isDeepStrictEqual(item.before, item.after))
    }, { seedReceipt, observations });
  }
  {
    const context = setup('fuzzy-only');
    const seedReceipt = seed(context);
    const observation = observe(context, scenarios.fuzzyOnly);
    record('fuzzy-only-cue-stays-exact-not-found', {
      notFoundStatus: observation.receipt.status === 2,
      exactNoMatchReceipt: /No prompt found/.test(observation.receipt.stderr),
      exactLibraryBytes: observation.exactBytesOrAbsence,
      exactFilesystemTree: observation.exactTree
    }, { seedReceipt, observation });
  }
  {
    const known = setup('absent-known', true), missing = setup('absent-missing', true);
    const knownObservation = observe(known, scenarios.absentKnownSeed);
    const missingObservation = observe(missing, scenarios.absentMissingTarget);
    record('absent-library-first-use-plan-stays-observational', {
      knownSeedSuccessfulGuidance: knownObservation.receipt.status === 0 && guidance(knownObservation.receipt),
      knownSeedLeavesAbsent: knownObservation.exactBytesOrAbsence && !knownObservation.after,
      missingStatusPreserved: missingObservation.receipt.status === 2 && /No prompt found/.test(missingObservation.receipt.stderr),
      missingLeavesAbsent: missingObservation.exactBytesOrAbsence && !missingObservation.after,
      bothTreesExact: knownObservation.exactTree && missingObservation.exactTree
    }, { knownObservation, missingObservation });
  }
  {
    const context = setup('explicit-empty');
    const seedReceipt = seed(context);
    const metadata = observe(context, scenarios.explicitEmptyMetadata);
    const body = observe(context, scenarios.explicitEmptyBody);
    record('explicit-empty-values-remain-authored-writes', {
      metadataAcknowledged: metadata.receipt.status === 0 && /Updated\s/.test(metadata.receipt.stderr),
      metadataCleared: row(metadata.before).description === 'Description to clear' && row(metadata.after).description === '',
      metadataHistoryExact: isDeepStrictEqual(row(metadata.before).versions, row(metadata.after).versions),
      emptyBodyAcknowledged: body.receipt.status === 0 && /Updated\s/.test(body.receipt.stderr),
      exactEmptyBody: row(body.after).body === '' && row(body.after).versions.find(version => version.id === row(body.after).defaultVersionId)?.content === '',
      minorVersionPreserved: row(body.before).defaultVersionId === row(body.after).defaultVersionId && row(body.before).versions.length === row(body.after).versions.length,
      stableIdentitySettings: row(body.before).id === row(body.after).id && isDeepStrictEqual(body.before.settings, body.after.settings)
    }, { seedReceipt, metadata, body });
  }
  {
    const context = setup('malformed');
    const invalid = '{invalid synthetic library\n';
    writeFileSync(context.library, invalid, { mode: 0o600 });
    const beforeTree = tree(context.directory), receipt = context.cli(scenarios.malformed);
    const afterTree = tree(context.directory), after = readFileSync(context.library, 'utf8');
    record('malformed-existing-library-preserves-read-error', {
      readErrorStatus: receipt.status === 1,
      actionableReadError: /valid|json|library/i.test(receipt.stderr) && !/Updated\s|No changes/i.test(receipt.stderr),
      exactMalformedBytes: after === invalid
    }, { receipt, invalid, after, beforeTree, afterTree, treeExact: isDeepStrictEqual(beforeTree, afterTree) });
  }
  const flags = results.flatMap(result => Object.values(result.checks));
  report = { evidenceType: 'independent actual packaged direct CLI no-change and explicit-empty editing', source, revision, node: process.version,
    results, passed: results.filter(result => result.pass).length, total: results.length,
    assertionsPassed: flags.filter(Boolean).length, assertionsTotal: flags.length };
} catch (error) {
  report = { evidenceType: 'independent actual packaged direct CLI no-change and explicit-empty editing', source, revision, incomplete: true, error: String(error.stack || error), results };
} finally {
  rmSync(root, { recursive: true, force: true });
  report.temporaryFilesRemoved = true;
  report.scripts = Object.fromEntries(['run.mjs', 'scenarios.json'].map(name => [name, hash(readFileSync(resolve(here, name)))]));
  report.artifacts = Object.fromEntries(['bin/promptdeck.mjs', 'src/cli/run.ts', 'src/core/library.ts', 'src/core/fileStore.ts'].map(name => [name, hash(readFileSync(resolve(source, name)))]));
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ output, passed: report.passed, total: report.total, assertionsPassed: report.assertionsPassed, assertionsTotal: report.assertionsTotal, incomplete: report.incomplete, error: report.error }));
