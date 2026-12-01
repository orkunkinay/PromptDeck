import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { gunzipSync } from "node:zlib";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const baselineFile = (name) => new URL(name, import.meta.url);
const readFullBaseline = (name) => JSON.parse(gunzipSync(readFileSync(baselineFile(name))));
const [browserPath, activityPath, computePath] = process.argv.slice(2);
const browserBaseline = readFullBaseline("browser-baseline.full.json.gz");
const computeBaseline = readFullBaseline("compute-baseline.full.json.gz");
const activityBaseline = readJson(baselineFile("activity-baseline.json"));
const browser = readJson(browserPath);
const activity = readJson(activityPath);
const compute = readJson(computePath);

const taskSamples = (report, condition) => report.results
  .filter((result) => result.name === "five-character-search" && result.condition === condition)
  .map(({ elapsedMs }) => elapsedMs);
const pairMean = (samples) => (samples[0] + samples[1]) / 2;
const equalBefore = taskSamples(browserBaseline, "equal");
const unequalBefore = taskSamples(browserBaseline, "unequal");
const equalAfter = taskSamples(browser, "equal");
const unequalAfter = taskSamples(browser, "unequal");
const unchangedRenders = ["same-reference-parent-render", "usage-only-new-object", "label-only-new-object"];
const findCall = (report, name) => report.results.find((result) => result.name === name);
const browserSemantics = (report) => report.results.map(({ elapsedMs, ...result }) => result);
const activitySemantics = (report) => report.results.map(({ callCount, calledPairs, ...result }) => result);
const computeRows = (report) => report.results.map(({ name, rows }) => ({ name, rows }));
const unequalGain = 1 - pairMean(unequalAfter) / pairMean(unequalBefore);
const equalDeltaMs = pairMean(equalAfter) - pairMean(equalBefore);
const checks = {
  consistentCandidateRevision: browser.revision === activity.revision && browser.revision === compute.revision,
  fixedTaskCounts: [equalBefore, unequalBefore, equalAfter, unequalAfter].every((samples) => samples.length === 2),
  baselineRepeatedComparison: unchangedRenders.every((name) => findCall(activityBaseline, name).callCount > 0),
  baselineDelay: unequalBefore.every((sample) => sample >= 50) && pairMean(unequalBefore) - pairMean(equalBefore) >= 20,
  unchangedComparisonReused: unchangedRenders.every((name) => findCall(activity, name).callCount === 0),
  initialAndChangedContentCalculated: ["initial-unequal", "same-id-minor-content", "right-equal-v1", "right-back-v2"]
    .every((name) => findCall(activity, name).callCount > 0),
  fullBrowserParity: isDeepStrictEqual(browserSemantics(browser), browserSemantics(browserBaseline)),
  fullComponentParity: isDeepStrictEqual(activitySemantics(activity), activitySemantics(activityBaseline)),
  fullComputeParity: isDeepStrictEqual(computeRows(compute), computeRows(computeBaseline)),
  unequalTaskTarget: unequalGain >= 0.25,
  equalReferenceGuard: equalDeltaMs <= 20,
};

console.log(JSON.stringify({
  evidenceType: "synthetic-fixed-comparison-reuse-checks",
  baselineRevision: browserBaseline.revision,
  candidateRevision: browser.revision,
  equalBefore, unequalBefore, equalAfter, unequalAfter,
  equalDeltaMs, unequalGain,
  checks,
}, null, 2));
if (!Object.values(checks).every(Boolean)) process.exitCode = 1;
