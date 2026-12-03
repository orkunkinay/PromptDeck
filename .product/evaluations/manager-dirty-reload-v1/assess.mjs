// Offline receipt assessment: an intentionally stopped observation is not a resource failure.
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
const [directory, output] = process.argv.slice(2);
if (!directory || !output) throw Error('OWNED_RUN_DIRECTORY NEW_ASSESSMENT_JSON required');
const bytes = await fs.readFile(directory + '/raw.json');
const raw = JSON.parse(bytes), owner = JSON.parse(await fs.readFile(directory + '/containment.json'));
const resource = {
  exactRaw: bytes.length <= 524288 && owner.rawBytes === bytes.length && owner.rawSha256 === createHash('sha256').update(bytes).digest('hex'),
  profileIdentities: owner.allObservedProfilesMatched === true &&
    JSON.stringify(owner.exactProfileIdentities.map(identity => identity.profile).sort()) === JSON.stringify(raw.cases.map(record => record.profilePath).sort()),
  quiescence: owner.liveBeforeRemoval === false && owner.liveAfterRemoval === false && owner.residueBeforeRemoval === 0 && owner.ownedParentAbsentAfterRemoval === true,
  deadline: owner.outerDeadlineMet === true && owner.outerExpired === false && owner.interrupted === false
};
const observedArms = { count: raw.cases.length, kinds: raw.cases.map(record => record.kind),
  complete: raw.cases.filter(record => record.complete === true).map(record => record.kind),
  outcomes: raw.cases.map(record => ({ kind: record.kind, complete: record.complete, observation: record.observation, failure: record.failure, checks: record.checks })) };
const complete = JSON.stringify(observedArms.kinds) === '["calibration","clean","dirty","explicit-save"]' &&
  raw.cases.every(record => record.complete === true && Object.keys(record.checks ?? {}).length > 0 && Object.values(record.checks).every(value => value === true)) &&
  raw.outcome === 'observed-awaiting-external-containment';
const resourceVerified = Object.values(resource).every(Boolean);
const dirty = raw.cases.find(record => record.kind === 'dirty');
const observationDeadlineMet = raw.overallExpired === false;
const admitted = resourceVerified && owner.contained === true && observationDeadlineMet && complete && owner.exitCode === 0 &&
  ['draft-absent-after-reload', 'contrary-real-leave-warning', 'contrary-exact-recovered-draft'].includes(dirty?.observation);
const assessment = { kind: raw.kind, resource, resourceVerified, observedArms, runnerExitCode: owner.exitCode,
  comparisonComplete: complete, observationDeadlineMet, outcome: admitted ? 'valid-discovery' : 'partial-or-incomplete',
  hypothesis: admitted ? dirty.observation === 'draft-absent-after-reload' ? 'supported-on-this-configuration' : 'contrary-observation' : 'open',
  observedDirtyOutcome: dirty?.observation ?? null,
  scope: 'Synthetic current extension-document reload only; no browser-quit, native window-close, crash, prevalence or other-configuration claim' };
await fs.writeFile(output, JSON.stringify(assessment, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
