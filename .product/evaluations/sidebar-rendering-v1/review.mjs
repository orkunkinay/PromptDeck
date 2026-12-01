import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

const before = JSON.parse(await readFile(new URL("./baseline.json", import.meta.url), "utf8"));
const after = JSON.parse(await readFile(new URL("./candidate.json", import.meta.url), "utf8"));
const keyboard = JSON.parse(await readFile(new URL("./keyboard-candidate.json", import.meta.url), "utf8"));
assert.equal(before.scenariosSha256, after.scenariosSha256);
assert.equal(before.fixturesSha256, after.fixturesSha256);

function median(numbers) {
  const sorted = [...numbers].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function samples(condition, kind) {
  return condition.profiles.flatMap(({ measurements }) =>
    measurements.filter((row) => row.kind === kind).map(({ elapsedMs }) => elapsedMs));
}

const review = {
  evidenceType: "synthetic",
  candidateRevision: after.sourceRevision,
  sequentialKeyboardPassed: keyboard.passed,
  conditions: []
};

for (const [index, condition] of after.conditions.entries()) {
  const prior = before.conditions[index];
  assert.deepEqual([condition.size, condition.width, condition.height], [prior.size, prior.width, prior.height]);
  const fresh = samples(condition, "fresh-broad-reveal");
  const warm = samples(condition, "warm-broad-reveal");
  const empty = samples(condition, "empty-query-reveal");
  const freshBaseline = median(samples(prior, "fresh-broad-reveal"));
  const warmBaseline = median(samples(prior, "warm-broad-reveal"));
  const behavior = condition.profiles.every(({ behavior, geometryBeforeScroll, geometryAfterScroll }, profileIndex) =>
    behavior.rowCount === condition.size && behavior.fullOrder && behavior.forwardTab && behavior.reverseTab &&
    behavior.farTab && behavior.keyboardSelection && behavior.tailVisible && behavior.selectedAttribute === "true" &&
    geometryBeforeScroll.firstRowHeight === 60 && geometryBeforeScroll.firstContentHeight === 40 &&
    geometryBeforeScroll.scrollHeight === geometryAfterScroll.scrollHeight &&
    Math.abs(geometryBeforeScroll.scrollHeight - prior.profiles[profileIndex].geometryBeforeScroll.scrollHeight) <= 64 &&
    !geometryBeforeScroll.horizontalPageOverflow);
  review.conditions.push({
    size: condition.size, viewport: [condition.width, condition.height],
    freshBaselineMedianMs: freshBaseline, freshCandidateMedianMs: median(fresh),
    freshGainPercent: +((1 - median(fresh) / freshBaseline) * 100).toFixed(2),
    warmBaselineMedianMs: warmBaseline, warmCandidateMedianMs: median(warm),
    warmGainPercent: +((1 - median(warm) / warmBaseline) * 100).toFixed(2),
    freshSamplesMs: fresh, emptySamplesMs: empty,
    headroomPassed: condition.size < 5000 ? median(fresh) <= freshBaseline + 25 :
      median(fresh) <= freshBaseline * .75 && median(warm) <= warmBaseline * .75 &&
      fresh.every((value) => value <= 500) && empty.every((value) => value <= 500),
    behaviorPassed: behavior
  });
}
review.passed = keyboard.passed && review.conditions.every(({ headroomPassed, behaviorPassed }) => headroomPassed && behaviorPassed);
const output = new URL("./first-candidate-review.json", import.meta.url);
await writeFile(output, JSON.stringify(review, null, 2) + "\n");
console.log(JSON.stringify(review, null, 2));
