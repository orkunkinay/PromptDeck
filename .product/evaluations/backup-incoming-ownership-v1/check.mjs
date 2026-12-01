import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [cli, sourceRevision] = process.argv.slice(2);
const runner = fileURLToPath(new URL("./run.mjs", import.meta.url));
const fixtures = JSON.parse(
  readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"),
);
const expectedErrors = new Map([
  ["primary-primary", 'both use "/shared"'],
  ["primary-alias", 'both use "/shared"'],
  ["alias-alias-case", 'both use "/shared"'],
  ["same-id-different-content", 'share ID "same"'],
  ["same-id-identical", 'share ID "same"'],
  ["legacy-ambiguous", 'both use "/shared"'],
]);
const processResult = spawnSync(
  process.execPath,
  [runner, cli, sourceRevision],
  { encoding: "utf8" },
);
if (processResult.status !== 0)
  throw new Error(processResult.stderr || "Fixture runner failed");
const recorded = JSON.parse(processResult.stdout);

try {
  const results = recorded.results.map((result) => {
    const fixture = fixtures.find(({ name }) => name === result.name);
    const expectedError = expectedErrors.get(result.name);
    const diagnostics = (message) =>
      Boolean(expectedError) &&
      message.includes("records 1 and 2") &&
      message.includes(expectedError) &&
      message.includes("Keep the original backup") &&
      message.includes("separate copy");
    const expectedRecords = fixture.backup.data.prompts.map(
      ({ id, command, aliases, body }) => ({ id, command, aliases, body }),
    );
    const incomingAfter = result.stored.filter(({ id }) => id !== "sentinel");
    const check = {
      seedInstalled: result.seed.status === 0,
      dryRunLeavesLibraryUnchanged: result.dryRunUnchanged,
      originalBackupUnchanged:
        readFileSync(
          join(recorded.directory, result.name + ".json"),
          "utf8",
        ) === JSON.stringify(fixture.backup),
      previewOutcome: expectedError
        ? result.preview.status !== 0 && diagnostics(result.preview.stderr)
        : result.preview.status === 0 &&
          JSON.parse(result.preview.stdout).newPromptCount ===
            expectedRecords.length,
      applyOutcome: expectedError
        ? result.apply.status !== 0 &&
          diagnostics(result.apply.stderr) &&
          result.applyUnchanged
        : result.apply.status === 0 &&
          result.apply.stderr.includes(`${expectedRecords.length} added`),
      persistedRecords: expectedError
        ? result.stored.length === 1 && result.stored[0].id === "sentinel"
        : JSON.stringify(incomingAfter) === JSON.stringify(expectedRecords) &&
          result.stored.length ===
            expectedRecords.length + Number(result.mode !== "replace"),
    };
    return {
      name: result.name,
      mode: result.mode,
      passed: Object.values(check).every(Boolean),
      check,
      previewStatus: result.preview.status,
      applyStatus: result.apply.status,
      receipt: result.apply.stderr,
      promptIds: result.stored.map(({ id }) => id),
    };
  });
  console.log(
    JSON.stringify(
      {
        evidenceType: "synthetic",
        sourceRevision,
        passed: results.filter(({ passed }) => passed).length,
        total: results.length,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(recorded.directory, { recursive: true, force: true });
}
