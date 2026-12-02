import { readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const [baselinePath, candidatePath, output] = process.argv.slice(2);
if (!output) throw Error("BASELINE_RECEIPT CANDIDATE_RECEIPT OUTPUT are required");
const load = (file) => JSON.parse(readFileSync(file, "utf8"));
const baseline = load(baselinePath);
const candidate = load(candidatePath);
const sortedKeys = (object) => Object.keys(object).sort();
const predicateByDownload = {
  markdown: "exactSavedMarkdown",
  retry: "retrySucceeds",
  downloads: "clickedRecordOnly"
};

function canonicalEmptyLists(text) {
  const boundary = text.indexOf("\n---\n", 4);
  if (!text.startsWith("---\n") || boundary < 0) throw Error("Missing Markdown front matter delimiters");
  const header = text.slice(0, boundary).replace(/^(aliases|tags):\n\[\]$/gm, "$1: []");
  return header + text.slice(boundary);
}

const comparable = !baseline.incomplete && !candidate.incomplete &&
  candidate.scenarioSha256 === baseline.scenarioSha256 &&
  candidate.runnerSha256 === baseline.runnerSha256 &&
  candidate.cliSha256 === baseline.cliSha256 &&
  isDeepStrictEqual(candidate.transportControl, baseline.transportControl) &&
  isDeepStrictEqual(candidate.results.map(x => x.id), baseline.results.map(x => x.id));
if (!comparable) throw Error("Raw frozen O31 receipts do not represent the same scenarios and tooling");

let changedMarkdown = 0;
const results = baseline.results.map((before, index) => {
  const after = candidate.results[index];
  const permittedFailures = new Set();
  const downloads = Object.entries(predicateByDownload).flatMap(([group, predicate]) => {
    const markdown = (row) => (row[group] ?? []).filter(item => item.filename.endsWith(".md"));
    const expected = markdown(before);
    const observed = markdown(after);
    if (!expected.length && !observed.length) return [];
    const changedByDesign = expected.some(item => canonicalEmptyLists(item.text) !== item.text);
    const exact = expected.length === observed.length && expected.every((item, itemIndex) => {
      const file = observed[itemIndex];
      return file.filename === item.filename && file.text === canonicalEmptyLists(item.text);
    });
    if (changedByDesign && exact) {
      permittedFailures.add(predicate);
      changedMarkdown += expected.length;
    }
    return [{ group, predicate, count: expected.length, changedByDesign, exact }];
  });
  const sameKeys = isDeepStrictEqual(sortedKeys(before.checks), sortedKeys(after.checks));
  const predicates = Object.fromEntries(Object.entries(before.checks).map(([name, ok]) => [name,
    ok === true && (after.checks[name] === true || (after.checks[name] === false && permittedFailures.has(name)))
  ]));
  return { id: before.id, passed: sameKeys && downloads.every(x => x.exact) && Object.values(predicates).every(Boolean), sameKeys, downloads, predicates };
});
const report = {
  baseline: baseline.revision, candidate: candidate.revision,
  rawHistorical: { baseline: [baseline.passed, baseline.total], candidate: [candidate.passed, candidate.total] },
  rule: "Insert a space and keep each empty alias or tag array on its own key line inside front matter. Every other byte of each actual Markdown file and all independent assertions must match.",
  changedMarkdown,
  passed: results.filter(x => x.passed).length,
  total: results.length,
  results
};
writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ rawHistorical: report.rawHistorical, changedMarkdown, passed: report.passed, total: report.total }));
if (changedMarkdown === 0 || report.passed !== report.total) process.exitCode = 1;
