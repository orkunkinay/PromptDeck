import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const [path] = process.argv.slice(2);
if (!path) throw new Error('Usage: score-fixed.mjs OBSERVATION.json[.gz]');
const input = readFileSync(path);
const bytes = path.endsWith('.gz') ? gunzipSync(input) : input;
const raw = JSON.parse(bytes);
const expectedIds = ['merge-update-external', 'merge-update-no-edit', 'merge-safe-external'];
const arms = expectedIds.map((id, index) => {
  const arm = raw.arms?.[index];
  const assessment = arm?.assessment;
  const validityChecks = Object.values(assessment?.validity ?? {});
  const valid = arm?.id === id && assessment?.valid === true && validityChecks.length === 19 &&
    validityChecks.every(check => check === true) && arm.closeEvent && arm.closeCompleted && arm.profileRemoved;
  const settingsPreserved = valid && assessment.expectedPreferencesPreserved === true;
  const noImporterSettingsWrite = valid && assessment.actualSettingsWrites.length === 0;
  return { id, valid: Boolean(valid), settingsPreserved: Boolean(settingsPreserved),
    noImporterSettingsWrite: Boolean(noImporterSettingsWrite), passed: Boolean(settingsPreserved && noImporterSettingsWrite) };
});
const complete = !raw.observerFailure && raw.arms?.length === expectedIds.length &&
  raw.cleanup?.closeCompleted && raw.cleanup?.profilesRemoved && !raw.cleanup?.deadlineHit;
const validObservation = Boolean(complete && arms.every(arm => arm.valid));
const score = key => [arms.filter(arm => arm[key]).length, arms.length];
console.log(JSON.stringify({
  kind: 'Matched prompt-only merge settings scope score', revision: raw.revision,
  rawSha256: createHash('sha256').update(bytes).digest('hex'), runnerSha256: raw.runnerSha256,
  validObservation, groups: score('passed'), settingsPreserved: score('settingsPreserved'),
  noImporterSettingsWrite: score('noImporterSettingsWrite'), arms
}, null, 2));
if (!validObservation) process.exitCode = 1;
