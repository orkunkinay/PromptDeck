import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

const cli = resolve(process.argv[2]);
const sourceRevision = process.argv[3] || null;
const directory = mkdtempSync(resolve(tmpdir(), "promptdeck-token-ownership-"));
const time = "2026-01-01T00:00:00.000Z";

function prompt(id, command, aliases = []) {
  const body = `Synthetic body for ${id}`;
  return {
    id,
    command,
    aliases,
    title: id,
    tags: [],
    body,
    description: "",
    defaultVersionId: "v1",
    versions: [
      {
        id: "v1",
        promptId: id,
        label: "Original",
        content: body,
        changelog: "",
        createdAt: time,
        createdBy: "local user",
        isDefault: true,
      },
    ],
    variants: [],
    variables: {},
    usageCount: 0,
    createdAt: time,
    updatedAt: time,
  };
}

function backup(name, prompts) {
  const path = resolve(directory, `${name}.json`);
  writeFileSync(
    path,
    JSON.stringify({
      kind: "promptdeck.backup",
      schemaVersion: 1,
      appVersion: "0.1.0",
      exportedAt: time,
      data: { prompts },
    }),
  );
  return path;
}

function call(library, ...args) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      PROMPTDECK_LIBRARY: resolve(directory, `${library}.json`),
    },
  });
  return {
    status: result.status,
    stdout: result.stdout.trimEnd(),
    stderr: result.stderr.trimEnd(),
  };
}

function listedIds(library) {
  const result = call(library, "list", "--json");
  if (result.status !== 0) throw new Error(result.stderr);
  return JSON.parse(result.stdout)
    .map(({ id }) => id)
    .sort();
}

const owner = prompt("local-owner", "/local", ["/reserved"]);
const secondary = prompt("local-secondary", "/secondary", ["/secondary-alias"]);
const unrelated = prompt("safe-peer", "/different", ["/other"]);
const scenarios = [
  {
    name: "incoming-primary-local-alias",
    incoming: prompt("incoming-primary", "/reserved"),
    token: "/reserved",
    conflicts: true,
  },
  {
    name: "incoming-alias-local-primary",
    incoming: prompt("incoming-alias", "/new-command", ["/LOCAL"]),
    token: "/local",
    conflicts: true,
  },
  {
    name: "incoming-alias-local-alias",
    incoming: prompt("incoming-both", "/new-command", ["/RESERVED"]),
    token: "/reserved",
    conflicts: true,
  },
  {
    name: "matching-id-cannot-claim-another-owner",
    incoming: { ...secondary, aliases: ["/reserved"] },
    token: "/reserved",
    conflicts: true,
  },
  {
    name: "distinct-tokens-are-added",
    incoming: prompt("incoming-distinct", "/new-command", ["/new-alias"]),
    token: "/new-alias",
    conflicts: false,
  },
  {
    name: "same-primary-can-update",
    incoming: prompt("incoming-update", "/local", ["/reserved"]),
    token: "/reserved",
    conflicts: true,
    replaceOnUpdate: true,
  },
];
const results = [];

try {
  for (const scenario of scenarios) {
    for (const mode of ["merge-safe", "merge-update"]) {
      const key = `${scenario.name}-${mode}`;
      const originalBackup = backup(`${key}-local`, [owner, secondary]);
      const incomingBackup = backup(`${key}-incoming`, [
        scenario.incoming,
        unrelated,
      ]);
      const setup = call(key, "import", originalBackup, "--mode", "replace");
      if (setup.status !== 0) throw new Error(setup.stderr);
      const preview = call(
        key,
        "import",
        incomingBackup,
        "--mode",
        mode,
        "--dry-run",
        "--json",
      );
      const summary = preview.status === 0 ? JSON.parse(preview.stdout) : null;
      const before = listedIds(key);
      const application = call(key, "import", incomingBackup, "--mode", mode);
      const after = listedIds(key);
      const resolution = call(key, "print", scenario.token);
      const replaceOwner = Boolean(
        scenario.replaceOnUpdate && mode === "merge-update",
      );
      const skip = scenario.conflicts && !replaceOwner;
      const expectedAfter = [
        secondary.id,
        unrelated.id,
        replaceOwner ? scenario.incoming.id : owner.id,
      ];
      if (!scenario.conflicts) expectedAfter.push(scenario.incoming.id);
      const expectedBody = skip ? owner.body : scenario.incoming.body;
      const checks = {
        previewClassifiesConflict:
          summary?.conflictCount === Number(scenario.conflicts) &&
          summary?.newPromptCount === (scenario.conflicts ? 1 : 2),
        previewLeavesLibraryIntact:
          before.join(",") === [owner.id, secondary.id].sort().join(","),
        reportsExpectedSkips:
          application.status === 0 &&
          application.stderr.includes(` ${Number(skip)} skipped.`),
        persistsOnlyExpectedPrompts:
          after.join(",") === expectedAfter.sort().join(","),
        resolvesExpectedBody:
          resolution.status === 0 && resolution.stdout === expectedBody,
      };
      results.push({
        scenario: scenario.name,
        mode,
        passed: Object.values(checks).every(Boolean),
        checks,
        summary,
        application,
        before,
        after,
        resolution,
      });
    }
  }
  const addKey = "authoring-control";
  const seeded = call(
    addKey,
    "import",
    backup("authoring-local", [owner]),
    "--mode",
    "replace",
  );
  if (seeded.status !== 0) throw new Error(seeded.stderr);
  const authoringControl = call(
    addKey,
    "add",
    "/reserved",
    "--content",
    "Synthetic incoming",
  );
  console.log(
    JSON.stringify(
      {
        evidenceType: "synthetic",
        sourceRevision,
        passed: results.filter(({ passed }) => passed).length,
        total: results.length,
        authoringControl,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
