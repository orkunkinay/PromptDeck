import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';

function reportFacts(raw, containment, order) {
  return {
    operationArms: raw.cases.filter(record => record.operation?.intervals?.length > 0).length,
    sequenceComplete: raw.outcome === 'observed-awaiting-external-containment' && raw.overallExpired === false && !raw.failure &&
      raw.cases.length === order.length && raw.cases.every((record, index) => record.size === order[index] && record.complete === true),
    observedProfilesMatched: containment.allObservedProfilesMatched === true,
    resourcesClean: containment.liveBeforeRemoval === false && containment.residueBeforeRemoval === 0 &&
      containment.ownedParentAbsentAfterRemoval === true && containment.liveAfterRemoval === false,
    deadlineMet: containment.outerDeadlineMet === true && containment.outerExpired === false,
    runnerExitSuccess: containment.exitCode === 0
  };
}

const read = name => fs.readFile(new URL(`./first/${name}.json`, import.meta.url));
const [rawBytes, containmentBytes, assessmentBytes] = await Promise.all(['raw', 'containment', 'assessment'].map(read));
const raw = JSON.parse(rawBytes);
const containment = JSON.parse(containmentBytes);
const assessment = JSON.parse(assessmentBytes);
const { runOrder } = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
assert.equal(createHash('sha256').update(rawBytes).digest('hex'), containment.rawSha256);
assert.equal(assessment.decision.conclusive, false);

const firstStop = {
  operationArms: 0,
  sequenceComplete: false,
  observedProfilesMatched: true,
  resourcesClean: true,
  deadlineMet: true,
  runnerExitSuccess: false
};
assert.deepEqual(reportFacts(raw, containment, runOrder), firstStop);

// Offline counterfactuals change one condition at a time. They represent no actual run.
assert.deepEqual(reportFacts(raw, { ...containment, residueBeforeRemoval: 1 }, runOrder), { ...firstStop, resourcesClean: false });
assert.deepEqual(reportFacts(raw, { ...containment, outerDeadlineMet: false, outerExpired: true }, runOrder), { ...firstStop, deadlineMet: false });
assert.deepEqual(reportFacts(raw, { ...containment, allObservedProfilesMatched: false }, runOrder), { ...firstStop, observedProfilesMatched: false });

const completed = {
  overallExpired: false,
  outcome: 'observed-awaiting-external-containment',
  cases: runOrder.map(size => ({ size, complete: true, operation: { intervals: [{ from: 16, to: 32, ms: 16, overlapMs: 8 }] } }))
};
const successfulExit = { ...containment, exitCode: 0 };
const completeFacts = {
  ...firstStop, operationArms: 4, sequenceComplete: true, runnerExitSuccess: true
};
assert.deepEqual(reportFacts(completed, successfulExit, runOrder), completeFacts);
assert.deepEqual(reportFacts({ ...completed, cases: [...completed.cases].sort((a, b) => a.size - b.size) }, successfulExit, runOrder),
  { ...completeFacts, sequenceComplete: false });
console.log(JSON.stringify({ controlsPassed: 6, firstStop, legacyFlags: assessment.checks, legacyDecision: assessment.decision }, null, 2));
