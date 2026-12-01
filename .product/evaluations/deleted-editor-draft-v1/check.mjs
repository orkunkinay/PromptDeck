import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const input = JSON.parse(readFileSync(process.argv[2], "utf8"));
const fields = ["title", "body", "subjectDefault", "variant", "note", "minor"];
const sameFields = ({ before, after }) => fields.every((field) => before[field] === after[field]);
const deletedFromStore = ({ before, records }) =>
  records.every(({ command }) => command !== `/${before.command}`);
const deletedNotice = ({ after }) => after.alerts.some((text) =>
  /deleted from the saved library/i.test(text) && /discard draft and continue/i.test(text));
const retainsDeletedDraft = (item) =>
  item.after.editorPresent === 1 && item.after.command === item.before.command &&
  sameFields(item) && deletedFromStore(item) && deletedNotice(item);
const checks = {
  "dirty selected saved record deleted in second tab": retainsDeletedDraft,
  "new draft on fallback survives passive usage": (item) =>
    item.after.editorPresent === 1 && sameFields(item) && item.after.alerts.length === 0,
  "clean selected record remote deletion control": (item) =>
    item.after.editorPresent === 1 && item.after.command !== item.before.command &&
    item.records.some(({ command }) => command === `/${item.after.command}`) &&
    deletedFromStore(item) && item.after.alerts.length === 0,
  "dirty newly created prompt deleted in second tab": retainsDeletedDraft,
  "dirty sole record deleted in second tab": (item) =>
    item.records.length === 0 && retainsDeletedDraft(item),
  "clean sole record deleted in second tab control": (item) =>
    item.records.length === 0 && item.after.editorPresent === 0 && item.after.alerts.length === 0,
};

assert.deepEqual(input.results.map(({ name }) => name), Object.keys(checks));
const cases = input.results.map((item) => ({ name: item.name, passed: checks[item.name](item) }));
console.log(JSON.stringify({
  kind: "synthetic-deleted-draft-fixed-checks",
  sourceRevision: input.revision,
  passed: cases.filter(({ passed }) => passed).length,
  total: cases.length,
  cases,
}, null, 2));
