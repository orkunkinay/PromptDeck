import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT');
const source = resolve(sourceArg);
const binary = resolve(source, 'bin/promptdeck.mjs');
const root = mkdtempSync('/tmp/pd054-discovery-');
const results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const row = library => library.prompts.find(prompt => prompt.command === '/empty-edit');
function fieldDifferences(before, after, pointer = '') {
  if (isDeepStrictEqual(before, after)) return [];
  if (before && after && typeof before === 'object' && typeof after === 'object') {
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(key =>
      fieldDifferences(before[key], after[key], pointer + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1')));
  }
  return [{ pointer, before, after }];
}
let report;
try {
  const probes = [
    { id: 'no-edit-flags-or-source', args: ['edit', '/empty-edit'] },
    { id: 'title-only-control', args: ['edit', '/empty-edit', '--title', 'Real updated title'] },
    { id: 'explicit-content-control', args: ['edit', '/empty-edit', '--content', 'EXPLICIT UPDATED BODY\n'] }
  ];
  for (const [index, probe] of probes.entries()) {
    const directory = resolve(root, String(index));
    mkdirSync(directory, { mode: 0o700 });
    const library = resolve(directory, 'library.json');
    const env = { ...process.env, PROMPTDECK_LIBRARY: library, TMPDIR: directory, EDITOR: '/usr/bin/false', VISUAL: '/usr/bin/false' };
    const cli = args => {
      const run = spawnSync(process.execPath, [binary, ...args, '--library', library], {
        env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10000
      });
      return { args, status: run.status, signal: run.signal, stdout: run.stdout, stderr: run.stderr, error: run.error?.message };
    };
    const seed = cli(['add', '/empty-edit', '--title', 'Original edit title', '--content', 'ORIGINAL EDIT BODY\n', '--tags', 'stable', '--alias', '/stable-alias', '--desc', 'Stable description']);
    if (seed.status !== 0) throw Error('Synthetic probe setup failed');
    const beforeBytes = readFileSync(library), before = JSON.parse(beforeBytes);
    const receipt = cli(probe.args);
    const afterBytes = readFileSync(library), after = JSON.parse(afterBytes);
    const beforePrompt = row(before), afterPrompt = row(after);
    const { updatedAt: oldPromptTime, ...oldAuthored } = beforePrompt;
    const { updatedAt: newPromptTime, ...newAuthored } = afterPrompt;
    results.push({ id: probe.id, seed, receipt, before, after, differences: fieldDifferences(before, after),
      observations: {
        acknowledgedUpdate: receipt.status === 0 && receipt.stderr.includes('Updated /empty-edit'),
        exactBytesUnchanged: beforeBytes.equals(afterBytes),
        promptTimestampChanged: oldPromptTime !== newPromptTime,
        libraryTimestampChanged: before.updatedAt !== after.updatedAt,
        exactRecordExceptUpdatedAt: isDeepStrictEqual(oldAuthored, newAuthored),
        historiesExact: isDeepStrictEqual(beforePrompt.versions, afterPrompt.versions),
        settingsExact: isDeepStrictEqual(before.settings, after.settings),
        oldDefault: beforePrompt.defaultVersionId, newDefault: afterPrompt.defaultVersionId,
        oldVersionCount: beforePrompt.versions.length, newVersionCount: afterPrompt.versions.length
      }, hashes: { before: hash(beforeBytes), after: hash(afterBytes) } });
  }
  report = { evidenceType: 'synthetic actual packaged CLI existing-prompt edit discovery', source, revision,
    node: process.version, boundary: 'Three invocations with stdin closed, no external editor requested; EDITOR/VISUAL bound to false as a fail-closed safeguard. No clipboard or desktop activity.',
    scripts: { 'run.mjs': hash(readFileSync(fileURLToPath(import.meta.url))) },
    artifacts: Object.fromEntries(['bin/promptdeck.mjs', 'src/cli/run.ts', 'src/core/library.ts'].map(name => [name, hash(readFileSync(resolve(source, name)))])), results };
} catch (error) {
  report = { evidenceType: 'synthetic actual packaged CLI existing-prompt edit discovery', source, revision, incomplete: true, error: String(error.stack || error), results };
} finally {
  rmSync(root, { recursive: true, force: true });
  report.temporaryFilesRemoved = true;
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify(results.map(({ id, receipt, observations, differences }) => ({ id, status: receipt.status, observations, changedFields: differences.map(item => item.pointer) }))));
