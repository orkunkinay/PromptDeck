import { readFileSync } from "node:fs";

const [input] = process.argv.slice(2);
const observed = JSON.parse(readFileSync(input, "utf8"));
const fields = ["title", "body", "defaultValue", "variant", "note", "minor"];
const fieldsEqual = (before, after) =>
  fields.every((field) => before[field] === after[field]);
const savedContent = (prompt) =>
  prompt.versions.find(({ id }) => id === prompt.defaultVersionId)?.content;
const recoveryVisible = (text) =>
  /discard draft.+load (?:the )?saved/iu.test(text);

const evaluate = {
  "dirty-same-record": ({ before, after, remote, visibleText }) => ({
    allSixFieldsRetained: fieldsEqual(before, after),
    explicitRecoveryVisible: recoveryVisible(visibleText),
    remoteVersionRetained:
      remote.title === "Remote title" &&
      remote.versions.length === 2 &&
      savedContent(remote) === "Remote body {{subject}}",
  }),
  "clean-same-record": ({ observed, stored }) => ({
    adoptsRemote:
      observed.title === "Remote title" &&
      observed.body === "Remote body {{subject}}" &&
      observed.title === stored.title &&
      observed.body === savedContent(stored),
  }),
  "dirty-unrelated-record": ({ before, after, stored }) => ({
    allSixFieldsRetained: fieldsEqual(before, after),
    localRecordUnchanged:
      stored.title === "Independent baseline" &&
      stored.defaultVersionId === "v1" &&
      savedContent(stored) === "Saved {{subject}}",
  }),
  "own-save-reload": ({ stored, observed }) => ({
    savedDraft:
      observed.title === "Local draft title" &&
      observed.body === "Local draft {{subject}}" &&
      observed.defaultValue === "Local default" &&
      observed.variant === "Local variant",
    storedMatches:
      observed.title === stored.title &&
      observed.body === savedContent(stored) &&
      observed.defaultValue === stored.variables.subject.defaultValue &&
      observed.variant === stored.variants[0].name,
    ordinaryEphemeralReset:
      observed.note === "Saved edit" && observed.minor === false,
  }),
  "rail-local-label-save": ({ stored, visibleText }) => ({
    railProposalSaved:
      stored.versions.find(({ id }) => id === "v1")?.label ===
      "Local rail label",
    noExternalConflict: !recoveryVisible(visibleText),
  }),
  "edit-during-own-save": ({ before, after, stored, visibleText }) => ({
    newTextRetained: before.title === after.title && before.body === after.body,
    submittedVersionSaved:
      stored.title === "Local draft title" &&
      savedContent(stored) === "Local draft {{subject}}",
    editorShowsUnsaved:
      /unsaved changes/iu.test(visibleText) && !recoveryVisible(visibleText),
  }),
};

const results = observed.results.map((scenario) => {
  const check = evaluate[scenario.name]?.(scenario);
  if (!check) throw new Error(`Unexpected fixed scenario ${scenario.name}`);
  return {
    name: scenario.name,
    passed: Object.values(check).every(Boolean),
    check,
  };
});
console.log(
  JSON.stringify(
    {
      evidenceType: "synthetic",
      sourceRevision: observed.revision,
      passed: results.filter(({ passed }) => passed).length,
      total: results.length,
      results,
    },
    null,
    2,
  ),
);
