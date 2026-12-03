import fs from 'node:fs/promises';
import os from 'node:os';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const root = path.resolve(fileURLToPath(new URL('../../../..', import.meta.url)));
export async function prepare(suite) {
  const lock = JSON.parse(await fs.readFile(new URL('./originals.json', import.meta.url)));
  const spec = lock.suites[suite]; if (!spec) throw Error('Unknown original suite');
  for (const [relative, expected] of Object.entries(lock.files)) {
    if (sha(await fs.readFile(path.join(root, relative))) !== expected) throw Error('Original source identity mismatch: ' + relative);
  }
  const filename = path.join(root, spec.runner), original = await fs.readFile(filename, 'utf8');
  const patches = [
    [spec.allocation, spec.allocation.replace('os.tmpdir()', 'globalThis.__historicalOwnership.parent')],
    ['    context = await chromium.launchPersistentContext(profile, {',
      '    current.profilePath = profile;\n    await globalThis.__historicalOwnership.beforeLaunch(current, profile, report);\n    await save();\n    context = await chromium.launchPersistentContext(profile, {'],
    ['    current.profileRemoved = true;', '    current.profileRemoved = await globalThis.__historicalOwnership.removed(profile);\n    if (!current.profileRemoved) throw new Error("Owned historical profile remains");'],
    ['  await fs.rm(temporary, { recursive: true, force: true });',
      '  await globalThis.__historicalOwnership.finish(temporary, context, report);'],
    [spec.finalRemoved, spec.finalRemoved.replace(': true', ': report.ownershipCleanup?.profilesRemoved === true')]
  ];
  let source = original;
  for (const [before, after] of patches) {
    if (source.split(before).length !== 2) throw Error('Ownership patch anchor count differs: ' + before);
    source = source.replace(before, after);
  }
  let reversed = source;
  for (const [before, after] of [...patches].reverse()) {
    if (reversed.split(after).length !== 2) throw Error('Ownership patch reverse anchor differs');
    reversed = reversed.replace(after, before);
  }
  if (reversed !== original) throw Error('Ownership-only round trip changed original source');
  const ownershipPatchedSha256 = sha(source);
  // Relocation only: keep every original import and import.meta URL bound to its historical location.
  source = source.replace(/from (['"])([^'"]+)\1/g, (whole, quote, target) => {
    const resolved = target.startsWith('.') ? pathToFileURL(path.resolve(path.dirname(filename), target)).href :
      target.startsWith('node:') ? target : import.meta.resolve(target);
    return 'from ' + JSON.stringify(resolved);
  });
  source = source.replaceAll('import.meta.url', JSON.stringify(pathToFileURL(filename).href));
  return { source, spec, lock, identity: { suite, originalPath: spec.runner, originalSha256: sha(original),
    ownershipPatchedSha256, relocatedSha256: sha(source), ownershipPatchCount: patches.length, roundTripExact: true } };
}
export async function finishOwnership({ temporary, parent, profiles, context, report, spec, startedAt }) {
  const closureKey = spec.cases === 5 ? 'contextCloseEventObserved' : 'closeEvent';
  const returnedKey = spec.cases === 5 ? 'browserClosed' : 'closeCompleted';
  const receipts = report.cases ?? [];
  const published = [...profiles].sort();
  const exactScope = path.dirname(temporary) === parent && published.length === spec.cases &&
    published.every(profile => path.dirname(profile) === temporary) &&
    JSON.stringify(receipts.map(entry => entry.profilePath).sort()) === JSON.stringify(published);
  const verified = [];
  for (const entry of receipts) {
    const scoped = typeof entry.profilePath === 'string' && path.dirname(entry.profilePath) === temporary && profiles.has(entry.profilePath);
    const absent = scoped && await fs.stat(entry.profilePath).then(() => false, error => { if (error.code === 'ENOENT') return true; throw error; });
    verified.push({ profilePath: entry.profilePath, closeEvent: entry[closureKey] === true,
      closureReturned: entry[returnedKey] === true, removalReported: entry.profileRemoved === true, absent });
  }
  const safe = exactScope && !context && !report.observerFailure && !report.closeFailure && !report.active &&
    verified.length === spec.cases && verified.every(entry => entry.closeEvent && entry.closureReturned && entry.removalReported && entry.absent);
  if (safe) await fs.rm(temporary, { recursive: true, force: true });
  const absent = await fs.stat(temporary).then(() => false, error => { if (error.code === 'ENOENT') return true; throw error; });
  const finishedAt = Date.now();
  report.ownershipCleanup = { exactScope, verified, contextReleased: !context, finishedAt, elapsedMs: finishedAt - startedAt,
    profilesRemoved: safe && absent, preservedForExternalSupervisor: !safe, deadlineMet: finishedAt - startedAt < spec.wallMs };
}
async function checkOwnership() {
  const results = [];
  for (const [suite, count, closureKey, returnedKey] of [['sidebar', 5, 'contextCloseEventObserved', 'browserClosed'], ['new', 6, 'closeEvent', 'closeCompleted']]) {
    for (const fault of ['none', 'unassigned-launch', 'later-unassigned-launch', 'missing-close-event', 'remaining-profile', 'wrong-scope', 'close-failure', 'observer-failure']) {
      const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-ownership-static-'));
      const temporary = path.join(parent, 'suite'); await fs.mkdir(temporary);
      const marker = path.join(temporary, 'owned-marker'); await fs.writeFile(marker, 'OWNED STATIC CONTROL');
      const profiles = new Set(Array.from({ length: count }, (_, index) => path.join(temporary, 'case-' + index)));
      const report = { cases: [...profiles].map(profilePath => ({ profilePath, [closureKey]: true, [returnedKey]: true, profileRemoved: true })) };
      try {
        if (fault === 'unassigned-launch') { report.active = report.cases[0]; report.cases = []; report.observerFailure = 'Synthetic launch rejected before context assignment'; }
        if (fault === 'later-unassigned-launch') { report.active = report.cases.pop(); report.observerFailure = 'Synthetic later launch rejected before context assignment'; }
        if (fault === 'missing-close-event') report.cases[0][closureKey] = false;
        if (fault === 'remaining-profile') await fs.mkdir(report.cases[0].profilePath);
        if (fault === 'wrong-scope') { profiles.add(path.join(parent, 'outside-suite')); report.cases.push({ profilePath: path.join(parent, 'outside-suite') }); }
        if (fault === 'close-failure') report.closeFailure = 'Synthetic close rejection';
        if (fault === 'observer-failure') report.observerFailure = 'Synthetic observation failure';
        await finishOwnership({ temporary, parent, profiles, context: undefined, report, spec: { cases: count, wallMs: 90000 }, startedAt: Date.now() });
        assert.equal(report.ownershipCleanup.profilesRemoved, fault === 'none');
        assert.equal(await fs.stat(temporary).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; }), fault !== 'none');
        if (fault !== 'none') assert.equal(await fs.readFile(marker, 'utf8'), 'OWNED STATIC CONTROL');
        results.push({ suite, fault, pass: true });
      } finally { await fs.rm(parent, { recursive: true, force: true }); }
    }
  }
  console.log(JSON.stringify({ kind: 'filesystem-only ownership controls; no product runtime', passed: results.length, total: results.length, results }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--check-ownership') await checkOwnership();
  else if (process.argv[2] === '--check') {
    for (const suite of ['sidebar', 'new']) {
      const prepared = await prepare(suite);
      execFileSync(process.execPath, ['--check', '--input-type=module'], { input: prepared.source });
      console.log(JSON.stringify(prepared.identity));
    }
  } else throw Error('Preparation supports --check or --check-ownership only; use released run.mjs for runtime');
}
