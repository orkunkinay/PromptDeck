import { readFileSync } from "node:fs";

const [subprocessPath, interactionPath] = process.argv.slice(2);
const subprocess = JSON.parse(readFileSync(subprocessPath, "utf8"));
const interactive = JSON.parse(readFileSync(interactionPath, "utf8"));
if (subprocess.revision !== interactive.revision)
  throw new Error("Both probes must use the same source revision");

const expectedBodies = new Map([
  ["implicit-pipe", subprocess.input],
  ["explicit-stdin", subprocess.input],
  ["inline-precedence", "INLINE"],
  ["file-precedence", "FILE CONTENT\n"],
  ["explicit-empty-inline", ""],
  ["empty-pipe", ""],
  ["explicit-empty-stdin", ""],
  ["whitespace-pipe", " \n\t"],
  ["conflicting-sources", null],
]);

const cli = subprocess.results.map(({ name, add, storedContent }) => {
  if (!expectedBodies.has(name))
    throw new Error(`Unexpected subprocess fixture ${name}`);
  const conflict = name === "conflicting-sources";
  const expected = expectedBodies.get(name);
  const checks = {
    exited: !add.error && add.status === Number(conflict),
    exactBody: storedContent === expected,
    receipt: conflict
      ? add.stderr.includes("Use either --content or --file, not both.")
      : add.stderr.includes("Added /capture"),
  };
  return {
    name,
    passed: Object.values(checks).every(Boolean),
    checks,
    storedContent,
    expected,
    status: add.status,
  };
});

const io = interactive.results.map(
  ({ name, status, reads, editorCalls, stderr, storedContent }) => {
    const cancel = name === "tty-editor-cancel";
    const editor = name !== "tty-no-source";
    const expected = cancel ? null : editor ? "\nEDITOR BODY\n" : "";
    const checks = {
      status: status === Number(cancel),
      neverReadsStdin: reads === 0,
      opensEditorOnlyWhenRequested: editorCalls === Number(editor),
      exactBody: storedContent === expected,
      receipt: stderr.some((message) =>
        message.includes(
          cancel
            ? "Editor exited without saving a prompt document."
            : "Added /capture",
        ),
      ),
    };
    return {
      name,
      passed: Object.values(checks).every(Boolean),
      checks,
      storedContent,
      expected,
      status,
    };
  },
);
const summarize = (data) => ({
  passed: data.filter(({ passed }) => passed).length,
  total: data.length,
  data,
});
console.log(
  JSON.stringify(
    {
      evidenceType: "synthetic",
      sourceRevision: subprocess.revision,
      cli: summarize(cli),
      interactive: summarize(io),
    },
    null,
    2,
  ),
);
