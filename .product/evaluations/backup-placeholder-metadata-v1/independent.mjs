import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const source = process.argv[2],
  output = process.argv[3],
  fixtures = JSON.parse(
    await fs.readFile(
      new URL("./independent-fixtures.json", import.meta.url),
      "utf8",
    ),
  ),
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "pd-placeholder-independent-")),
  time = "2026-01-02T00:00:00Z",
  settings = {
    schemaVersion: 1,
    theme: "system",
    trigger: ";;",
    insertionMode: "prefer-direct",
    disabledHosts: [],
    favoritePromptIdsByHost: {},
    rememberVariableValues: true,
    telemetryEnabled: false,
  },
  results = [];
const make = (f, variables) => ({
  id: "independent",
  command: "/independent",
  aliases: [],
  title: "Independent template",
  body: f.body,
  tags: [],
  description: "",
  defaultVersionId: "v1",
  versions: [
    {
      id: "v1",
      promptId: "independent",
      label: "Original",
      content: f.body,
      changelog: "Fixture",
      createdAt: time,
      createdBy: "local user",
      isDefault: true,
    },
  ],
  variables,
  variants: [],
  usageCount: 0,
  createdAt: time,
  updatedAt: time,
});
try {
  for (const f of fixtures.cases)
    for (const mode of ["merge-safe", "merge-update"]) {
      const local = make(f, f.local),
        incoming = make(f, f.incoming);
      if (f.addedContent) {
        incoming.versions[0].isDefault = false;
        incoming.versions.push({
          ...incoming.versions[0],
          id: "v2",
          content: f.addedContent,
          isDefault: true,
        });
        incoming.defaultVersionId = "v2";
        incoming.body = f.addedContent;
      }
      const library = path.join(tmp, "library.json"),
        backup = path.join(tmp, "backup.json");
      await fs.writeFile(
        library,
        JSON.stringify({ prompts: [local], settings }),
      );
      await fs.writeFile(
        backup,
        JSON.stringify({
          kind: "promptdeck.backup",
          schemaVersion: 1,
          appVersion: "0.1.0",
          exportedAt: time,
          data: { prompts: [incoming] },
        }),
      );
      const cli = (args) =>
        spawnSync(
          process.execPath,
          [source + "/bin/promptdeck.mjs", "--library", library, ...args],
          { encoding: "utf8" },
        );
      const before = await fs.readFile(library, "utf8"),
        dry = cli(["import", backup, "--mode", mode, "--dry-run", "--json"]),
        summary = JSON.parse(dry.stdout),
        nonmutating = before === (await fs.readFile(library, "utf8")),
        applied = cli(["import", backup, "--mode", mode]),
        saved = JSON.parse(await fs.readFile(library, "utf8")).prompts[0],
        printed = cli(["print", "/independent", "--strict"]);
      let passed =
        nonmutating && applied.status === 0 && summary.conflictCount === 0;
      if (f.expect === "compatible-merge")
        passed &&=
          summary.mergedPromptCount === 1 &&
          saved.versions.length === 2 &&
          saved.defaultVersionId === "v2" &&
          saved.variables.style.defaultValue === f.expectedNewDefault &&
          JSON.stringify(saved.variables.style.options) ===
            JSON.stringify(f.incoming.style.options) &&
          printed.stdout.trim() === f.expectedPrint;
      else passed &&= summary.unchangedPromptCount === 1;
      if (
        f.name === "recent-only-no-history-overwrite" ||
        f.expect === "compatible-merge"
      )
        passed &&= saved.variables.audience.recentValues[0] === "local-history";
      results.push({
        name: f.name + " " + mode,
        passed,
        observed: {
          summary,
          nonmutating,
          status: applied.status,
          variables: saved.variables,
          versionCount: saved.versions.length,
          print: {
            status: printed.status,
            out: printed.stdout,
            error: printed.stderr,
          },
        },
      });
    }
  const report = {
    source,
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    results,
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      passed: report.passed,
      total: report.total,
      failures: results.filter((r) => !r.passed),
    }),
  );
} finally {
  await fs.rm(tmp, { recursive: true, force: true });
}
