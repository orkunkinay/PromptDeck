import { performance } from "node:perf_hooks";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const repo = resolve(process.argv[2] ?? process.cwd());
const { build } = await import(pathToFileURL(resolve(repo, "node_modules/esbuild/lib/main.js")));
const bundle = await build({
  entryPoints: [resolve(repo, "src/shared/versioning/versionService.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const moduleUrl = `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString("base64")}`;
const { diffLines } = await import(moduleUrl);
const median = (numbers) => [...numbers].sort((first, second) => first - second)[Math.floor(numbers.length / 2)];

diffLines("line one\nline two", "line one\nline three");
const results = [];
for (const count of [100, 1000, 3000]) {
  const lines = Array.from({ length: count }, (_, index) =>
    `Step ${index + 1}: inspect synthetic case and record whether the response meets the expected criteria.`);
  const base = lines.join("\n");
  const changed = [...lines];
  changed[Math.floor(count / 2)] = "Record one revised synthetic requirement here.";
  for (const [scenario, other] of [["identical", base], ["one edited line", changed.join("\n")]]) {
    const samplesMs = [];
    for (let repeat = 0; repeat < 5; repeat += 1) {
      const before = performance.now();
      const result = diffLines(base, other);
      samplesMs.push(performance.now() - before);
      if (result.length < count) throw new Error("Unexpected diff row count");
    }
    results.push({ count, scenario, medianMs: median(samplesMs), samplesMs });
  }
}
console.log(JSON.stringify({ evidenceType: "synthetic", node: process.version, results }, null, 2));
