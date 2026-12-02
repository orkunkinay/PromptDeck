import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { prompts } from './fixture.mjs';

const [primaryPath, partialPath, output] = process.argv.slice(2);
const primary = JSON.parse(readFileSync(primaryPath));
const partial = JSON.parse(readFileSync(partialPath));
const frozen = JSON.parse(readFileSync(new URL('./frozen-positive-identities.json', import.meta.url)));
const results = [];
const record = (name, passed, observed) => results.push({ name, passed, observed });
const negatives = new Set(['fuzzy-canonical-control', 'fuzzy-description-control']);
for (const item of primary.cases ?? []) {
  const negative = negatives.has(item.id);
  const expectedPass = negative
    ? item.promptObservation.rows.length === 0 && item.text === 'BEFORE\n\nAFTER' && item.copies.length === 0
    : item.pass;
  record(item.id, expectedPass, { rows: item.promptObservation.rows, text: item.text, copies: item.copies });
  const unchanged = negative || item.id === 'absent-first-control' || item.id === 'explicit-cancel-matching';
  const used = item.library.prompts.filter(prompt => prompt.usageCount > 0);
  record(item.id + ' usage ownership', unchanged
    ? used.length === 0
    : used.length === 1 && used[0].id === 'release-audit' && used[0].usageCount === 1,
  used.map(({ id, usageCount }) => ({ id, usageCount })));
}
for (const expected of frozen.cases) {
  const actual = partial.cases?.find(item => item.id === expected.id);
  const row = actual?.promptObservation.rows[0] ?? '';
  record(expected.id + ' retains baseline identity', Boolean(actual?.pass && actual.text === expected.text &&
    row.startsWith('/release-auditRelease audit') && row.includes('Assess rollout hazards') && isDeepStrictEqual(actual.copies, expected.copies)),
  { baselineRow: expected.firstRow, candidateRow: row, baselineText: expected.text, candidateText: actual?.text });
}
for (const name of ['unique-exact-alias', 'unique-bare-alias', 'shared-search-insert', 'copy-recorder-only']) {
  const item = primary.cases?.find(item => item.id === name);
  record(name + ' has only canonical parent alias row', Boolean(item && item.promptObservation.rows.length === 1 &&
    item.promptObservation.rows[0].startsWith('/release-auditRelease audit')),
  item?.promptObservation.rows);
}
record('native hosts completed and profiles removed', primary.completed && primary.profileRemoved && partial.completed && partial.profileRemoved,
  { primary: [primary.completed, primary.profileRemoved], partial: [partial.completed, partial.profileRemoved] });
const report = { evidenceType: 'independent synthetic raw-output audit', revision: primary.revision,
  passed: results.filter(item => item.passed).length, total: results.length, results };
if (output) writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ passed: report.passed, total: report.total, failed: results.filter(item => !item.passed).map(item => item.name) }));
