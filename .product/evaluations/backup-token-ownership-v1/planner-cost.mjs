import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const { createImportPlan: baseline } = await import(
  pathToFileURL(resolve(process.argv[2]))
);
const { createImportPlan: candidate } = await import(
  pathToFileURL(resolve(process.argv[3]))
);

const time = "2026-01-01T00:00:00.000Z";
const makePrompt = (prefix, index) => {
  const id = `${prefix}-${index}`;
  return {
    id,
    title: id,
    command: `/${id}`,
    aliases: [`/${id}-alternate`],
    tags: [],
    variants: [],
    variables: {},
    createdAt: time,
    updatedAt: time,
    usageCount: 0,
    defaultVersionId: "v1",
    versions: [{ id: "v1", content: `Synthetic ${id}` }],
  };
};
const results = [];
for (const count of [100, 5000]) {
  const own = Array.from({ length: count }, (_, i) => makePrompt("local", i));
  const incoming = Array.from({ length: count }, (_, i) =>
    i % 2 ? structuredClone(own[i]) : makePrompt("new", i),
  );
  const backup = { data: { prompts: incoming } };
  const samples = { baseline: [], candidate: [] };
  const planners = { baseline, candidate };
  for (let rep = -2; rep < 7; rep++) {
    const order =
      rep % 2 === 0 ? ["baseline", "candidate"] : ["candidate", "baseline"];
    for (const key of order) {
      const start = performance.now();
      const { summary } = planners[key](own, {}, backup);
      const elapsed = performance.now() - start;
      if (
        summary.newPromptCount !== count / 2 ||
        summary.unchangedPromptCount !== count / 2 ||
        summary.conflictCount !== 0
      ) {
        throw new Error(`Unexpected classification for ${key}.`);
      }
      if (rep >= 0) samples[key].push(elapsed);
    }
  }
  const median = (values) =>
    [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  results.push({
    count,
    samplesMs: samples,
    medianBaselineMs: median(samples.baseline),
    medianCandidateMs: median(samples.candidate),
  });
}
console.log(
  JSON.stringify(
    {
      evidenceType: "synthetic",
      kind: "planner-only, descriptive",
      baseline: process.argv[4] || null,
      candidate: process.argv[5] || null,
      node: process.version,
      results,
    },
    null,
    2,
  ),
);
