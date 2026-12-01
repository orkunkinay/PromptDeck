import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
const [cliArg, revision = "unspecified"] = process.argv.slice(2);
if (!cliArg)
  throw new Error("Usage: node run.mjs <packaged-cli> <source-revision>");
const cli = resolve(cliArg),
  directory = mkdtempSync(resolve(tmpdir(), "pd-placeholder-backup-"));
const stamp = "2026-01-01T00:00:00.000Z";
const base = {
  id: "template",
  title: "Template",
  command: "/template",
  aliases: [],
  tags: [],
  description: "",
  body: "Hello {{audience}}",
  defaultVersionId: "v1",
  versions: [
    {
      id: "v1",
      promptId: "template",
      label: "Original",
      content: "Hello {{audience}}",
      changelog: "Fixture",
      createdAt: stamp,
      createdBy: "local user",
      isDefault: true,
    },
  ],
  variants: [],
  variables: {
    audience: {
      name: "audience",
      required: true,
      inputKind: "text",
      defaultValue: "local",
      recentValues: ["old"],
    },
  },
  createdAt: stamp,
  updatedAt: stamp,
  usageCount: 0,
};
const cases = [];
function add(name, mutate, category = "same-history-change") {
  const incoming = structuredClone(base);
  mutate(incoming);
  cases.push({ name, category, incoming });
}
add("default-only", (p) => (p.variables.audience.defaultValue = "updated"));
add("required-only", (p) => (p.variables.audience.required = false));
add("textarea-kind", (p) => (p.variables.audience.inputKind = "textarea"));
add("select-kind-options", (p) => {
  p.variables.audience.inputKind = "select";
  p.variables.audience.options = ["local", "updated"];
});
add("select-option-order", (p) => {
  p.variables.audience.inputKind = "select";
  p.variables.audience.options = ["updated", "local"];
});
add(
  "recent-values-only",
  (p) => (p.variables.audience.recentValues = ["new"]),
  "ordinary-control",
);
add(
  "definition-key-order",
  (p) =>
    (p.variables = {
      audience: {
        recentValues: ["old"],
        defaultValue: "local",
        inputKind: "text",
        required: true,
        name: "audience",
      },
    }),
  "ordinary-control",
);
add(
  "implicit-text-kind",
  (p) => delete p.variables.audience.inputKind,
  "ordinary-control",
);
add(
  "generated-missing-definition",
  (p) => (p.variables = {}),
  "generated-definition",
);
add(
  "new-placeholder-history",
  (p) => {
    p.versions.push({
      ...p.versions[0],
      id: "v2",
      content: "Hello {{audience}} at {{place}}",
      isDefault: true,
    });
    p.versions[0].isDefault = false;
    p.defaultVersionId = "v2";
    p.body = p.versions[1].content;
    p.variables.place = { name: "place", required: true, inputKind: "text" };
  },
  "compatible-history",
);
add(
  "unchanged-placeholder-history",
  (p) => {
    p.versions.push({
      ...p.versions[0],
      id: "v2",
      content: "Welcome {{audience}}",
      isDefault: true,
    });
    p.versions[0].isDefault = false;
    p.defaultVersionId = "v2";
    p.body = p.versions[1].content;
  },
  "compatible-history",
);
add(
  "existing-definition-change-with-history",
  (p) => {
    p.versions.push({
      ...p.versions[0],
      id: "v2",
      content: "Welcome {{audience}}",
      isDefault: true,
    });
    p.versions[0].isDefault = false;
    p.defaultVersionId = "v2";
    p.body = p.versions[1].content;
    p.variables.audience.defaultValue = "updated";
  },
  "history-with-conflict",
);
cases.find((c) => c.name === "select-option-order").local =
  structuredClone(base);
cases.find((c) => c.name === "select-option-order").local.variables.audience = {
  ...base.variables.audience,
  inputKind: "select",
  options: ["local", "updated"],
};
const optional = structuredClone(base);
delete optional.variables.audience.defaultValue;
const optionalIncoming = structuredClone(optional);
optionalIncoming.variables.audience.required = false;
cases.push({
  name: "required-no-default",
  category: "same-history-change",
  local: optional,
  incoming: optionalIncoming,
});
function backup(name, p) {
  const file = resolve(directory, name + ".json");
  writeFileSync(
    file,
    JSON.stringify({
      kind: "promptdeck.backup",
      schemaVersion: 1,
      appVersion: "0.1.0",
      exportedAt: stamp,
      data: { prompts: [p] },
    }),
  );
  return file;
}
function call(library, args) {
  const r = spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    env: { ...process.env, PROMPTDECK_LIBRARY: library },
  });
  return {
    args,
    status: r.status,
    stdout: r.stdout.trimEnd(),
    stderr: r.stderr.trimEnd(),
  };
}
const original = backup("original", base),
  results = [];
for (const scenario of cases) {
  const incoming = backup(scenario.name, scenario.incoming);
  for (const mode of ["merge-safe", "merge-update"]) {
    const library = resolve(directory, scenario.name + "-" + mode + ".json");
    const localBackup = scenario.local
      ? backup(scenario.name + "-local", scenario.local)
      : original;
    const seed = call(library, ["import", localBackup, "--mode", "replace"]);
    const before = readFileSync(library, "utf8");
    const preview = call(library, [
      "import",
      incoming,
      "--mode",
      mode,
      "--dry-run",
      "--json",
    ]);
    const dryRunUnchanged = readFileSync(library, "utf8") === before;
    const apply = call(library, ["import", incoming, "--mode", mode]);
    const show = call(library, ["show", "/template", "--json"]);
    const print = call(library, ["print", "/template", "--strict"]);
    results.push({
      name: scenario.name,
      category: scenario.category,
      mode,
      incoming: scenario.incoming,
      seed,
      preview,
      dryRunUnchanged,
      apply,
      show,
      print,
    });
  }
}
console.log(
  JSON.stringify(
    {
      suiteVersion: 1,
      evidenceType: "synthetic",
      sourceRevision: revision,
      node: process.version,
      directory,
      results,
    },
    null,
    2,
  ),
);
