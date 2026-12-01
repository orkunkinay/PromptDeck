import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
const source = process.argv[2],
  output = process.argv[3],
  { build } = await import(
    pathToFileURL(path.resolve("node_modules/esbuild/lib/main.js"))
  ),
  bundle = await build({
    entryPoints: [source + "/src/shared/backup/importPlan.ts"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
  }),
  planner = await import(
    "data:text/javascript;base64," +
      Buffer.from(bundle.outputFiles[0].contents).toString("base64")
  ),
  time = "2026-01-02T00:00:00Z",
  temp = await fs.mkdtemp(path.join(os.tmpdir(), "pd-owner-review-"));
const make = (id, command, aliases = [], body = "BODY " + id, title = id) => ({
    id,
    command,
    aliases,
    title,
    body,
    tags: [],
    description: "",
    defaultVersionId: "v1",
    versions: [
      {
        id: "v1",
        promptId: id,
        label: "Original",
        content: body,
        changelog: "Fixture",
        createdAt: time,
        createdBy: "local user",
        isDefault: true,
      },
    ],
    variables: {},
    variants: [],
    usageCount: 0,
    createdAt: time,
    updatedAt: time,
  }),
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
  keeper = make("keeper", "/origin", ["/North"]),
  second = make("second", "/second", ["/south"]),
  sentinel = make("sentinel", "/unrelated", ["/third"]),
  addon = make("addition", "/fresh-add", ["/fresh-alias"]),
  locals = [keeper, second, sentinel];
const scenarios = [
  {
    name: "case unprefixed primary into alias",
    incoming: make("incoming", "NORTH"),
    blocked: true,
  },
  {
    name: "unprefixed alias into primary",
    incoming: make("incoming", "/novel", ["OrIgIn"]),
    blocked: true,
  },
  {
    name: "unprefixed alias into alias",
    incoming: make("incoming", "/novel", ["nOrTh"]),
    blocked: true,
  },
  {
    name: "same ID into other primary",
    incoming: { ...second, command: "/ORIGIN" },
    blocked: true,
  },
  {
    name: "same owner aliases into other primary",
    incoming: { ...keeper, aliases: ["/SECOND"] },
    blocked: true,
  },
  {
    name: "matching primary into other alias",
    incoming: make("incoming", "ORIGIN", ["SOUTH"]),
    blocked: true,
  },
  {
    name: "same ID legitimate replacement",
    incoming: {
      ...keeper,
      title: "Updated keeper",
      body: "UPDATED",
      versions: [{ ...keeper.versions[0], content: "UPDATED" }],
    },
    replacement: true,
  },
  {
    name: "canonical primary legitimate replacement",
    incoming: make("incoming", "ORIGIN", ["north"], "UPDATED"),
    replacement: true,
  },
  {
    name: "unrelated prompt added",
    incoming: make("incoming", "/novel", ["/new-shortcut"]),
    addition: true,
  },
  ...["same", "different"].map((kind) => {
    const incoming = {
      ...keeper,
      id: kind === "same" ? keeper.id : "incoming-history",
      defaultVersionId: "v2",
      body: "SECOND VERSION",
      versions: [
        ...keeper.versions.map((v) => ({
          ...v,
          promptId: kind === "same" ? keeper.id : "incoming-history",
        })),
        {
          ...keeper.versions[0],
          id: "v2",
          promptId: kind === "same" ? keeper.id : "incoming-history",
          content: "SECOND VERSION",
          isDefault: true,
        },
      ],
    };
    return {
      name: "compatible version merge " + kind + " ID",
      incoming,
      merged: true,
    };
  }),
];
const wrap = (prompts) => ({
    kind: "promptdeck.backup",
    schemaVersion: 1,
    appVersion: "0.1.0",
    exportedAt: time,
    data: { prompts },
  }),
  results = [];
try {
  for (const scenario of scenarios)
    for (const mode of ["merge-safe", "merge-update"]) {
      const imported = [scenario.incoming, addon],
        plan = planner.createImportPlan(locals, settings, wrap(imported)),
        result = planner.applyImportPlanToState(plan, mode),
        replaces = scenario.replacement && mode === "merge-update",
        expectedIds = [
          "second",
          "sentinel",
          "addition",
          replaces ? scenario.incoming.id : "keeper",
          ...(scenario.addition ? ["incoming"] : []),
        ].sort(),
        actualIds = result.prompts.map((p) => p.id).sort(),
        owner = result.prompts.find(
          (p) => p.command.toLowerCase().replace(/^\//, "") === "origin",
        ),
        expectedBody = scenario.merged
          ? "SECOND VERSION"
          : replaces
            ? "UPDATED"
            : keeper.body;
      const passed =
        JSON.stringify(actualIds) === JSON.stringify(expectedIds) &&
        owner.versions.find((v) => v.id === owner.defaultVersionId).content ===
          expectedBody &&
        result.skippedConflictCount ===
          (scenario.blocked || (scenario.replacement && !replaces) ? 1 : 0) &&
        (!scenario.merged ||
          (result.mergedPromptCount === 1 &&
            owner.versions.length === 2 &&
            owner.id === "keeper"));
      results.push({
        name: "planner " + scenario.name + " " + mode,
        passed,
        observed: {
          summary: plan.summary,
          conflicts: plan.conflicts,
          ids: actualIds,
          ownerBody: owner.versions.find((v) => v.id === owner.defaultVersionId)
            .content,
          resultCounts: {
            imported: result.importedPromptCount,
            merged: result.mergedPromptCount,
            skipped: result.skippedConflictCount,
          },
        },
        expected: { ids: expectedIds, ownerBody: expectedBody },
      });
      const library = path.join(temp, "library.json"),
        backup = path.join(temp, "backup.json"),
        cli = path.join(source, "bin/promptdeck.mjs");
      await fs.writeFile(
        library,
        JSON.stringify({ prompts: locals, settings }),
      );
      await fs.writeFile(backup, JSON.stringify(wrap(imported)));
      const call = (...args) =>
          spawnSync(process.execPath, [cli, ...args], {
            env: { ...process.env, PROMPTDECK_LIBRARY: library },
            encoding: "utf8",
          }),
        bytesBefore = await fs.readFile(library, "utf8"),
        dry = call("import", backup, "--mode", mode, "--dry-run", "--json"),
        nonmutating = bytesBefore === (await fs.readFile(library, "utf8")),
        application = call("import", backup, "--mode", mode),
        persisted = JSON.parse(await fs.readFile(library, "utf8")),
        printed = call("print", "/origin"),
        peer = call("print", "/second"),
        untouched = call("print", "/unrelated"),
        ids = persisted.prompts.map((p) => p.id).sort();
      results.push({
        name: "CLI " + scenario.name + " " + mode,
        passed:
          dry.status === 0 &&
          nonmutating &&
          application.status === 0 &&
          JSON.stringify(ids) === JSON.stringify(expectedIds) &&
          printed.status === 0 &&
          printed.stdout.trimEnd() === expectedBody &&
          peer.stdout.trimEnd() === second.body &&
          untouched.stdout.trimEnd() === sentinel.body,
        observed: {
          dryStatus: dry.status,
          summary: JSON.parse(dry.stdout),
          nonmutating,
          applicationStatus: application.status,
          applicationMessage: application.stderr.trim(),
          ids,
          printed: printed.stdout.trimEnd(),
          peer: peer.stdout.trimEnd(),
          sentinel: untouched.stdout.trimEnd(),
        },
      });
    }
  const internal = [
      make("backup-one", "/duplicate"),
      make("backup-two", "/DUPLICATE"),
    ],
    internalPlan = planner.createImportPlan([], settings, wrap(internal)),
    internalResult = planner.applyImportPlanToState(internalPlan, "merge-safe"),
    corruptLocals = [make("local-one", "/same"), make("local-two", "/SAME")],
    corruptPlan = planner.createImportPlan(
      corruptLocals,
      settings,
      wrap([make("third-owner", "/same")]),
    ),
    corruptResult = planner.applyImportPlanToState(corruptPlan, "merge-update");
  const report = {
    kind: "independent-backup-owner-v1",
    source,
    fixtureSha256: createHash("sha256")
      .update(JSON.stringify(scenarios))
      .digest("hex"),
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    results,
    deferredObservations: {
      incomingInternalDuplicateOwners: internalResult.prompts.length,
      incomingInternalConflicts: internalPlan.conflicts.length,
      alreadyAmbiguousLocalOwners: corruptResult.prompts.length,
      alreadyAmbiguousPlanConflicts: corruptPlan.conflicts,
    },
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify(
      {
        passed: report.passed,
        total: report.total,
        failures: results.filter((r) => !r.passed),
        deferredObservations: report.deferredObservations,
      },
      null,
      2,
    ),
  );
} finally {
  await fs.rm(temp, { recursive: true, force: true });
}
