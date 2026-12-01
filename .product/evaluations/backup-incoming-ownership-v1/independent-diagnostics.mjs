import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const source = process.argv[2],
  output = process.argv[3],
  temp = await fs.mkdtemp(path.join(os.tmpdir(), "pd-incoming-independent-")),
  time = "2026-01-02T00:00:00Z",
  make = (id, command, aliases = []) => ({
    id,
    command,
    aliases,
    title: "Fixture " + id,
    body: "Body " + id,
    tags: [],
    description: "",
    defaultVersionId: "v1",
    versions: [
      {
        id: "v1",
        promptId: id,
        label: "Original",
        content: "Body " + id,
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
  a = make("one", "/alpha", ["/Echo"]),
  b = make("two", "/beta", ["/other"]),
  sentinel = make("sentinel", "/sentinel"),
  cases = [
    {
      name: "escaped control duplicate ID",
      schema: 1,
      prompts: [
        make("synthetic\n\u0007id", "/one"),
        make("synthetic\n\u0007id", "/two"),
      ],
      bad: true,
      token: "synthetic",
      positions: [1, 2],
    },
  ];
const results = [];
try {
  for (const f of cases)
    for (const mode of ["merge-safe", "merge-update", "replace"]) {
      const library = path.join(temp, "library.json"),
        file = path.join(temp, "incoming.json"),
        snapshot = path.join(temp, "library.json.pre-import-backup.json"),
        settings = { theme: "dark", trigger: "!!", telemetryEnabled: false };
      await fs.writeFile(
        library,
        JSON.stringify({ prompts: [sentinel], settings }),
      );
      const original = JSON.stringify({
        kind: "promptdeck.backup",
        schemaVersion: f.schema,
        appVersion: "0.1.0",
        exportedAt: time,
        data: {
          prompts: f.prompts,
          settings: { theme: "light", trigger: "??" },
        },
      });
      await fs.writeFile(file, original);
      const before = await fs.readFile(library, "utf8");
      const call = (args) => {
        const r = spawnSync(
          process.execPath,
          [
            source + "/bin/promptdeck.mjs",
            "--library",
            library,
            "import",
            file,
            "--mode",
            mode,
            ...args,
          ],
          { encoding: "utf8" },
        );
        return { status: r.status, out: r.stdout, error: r.stderr };
      };
      const dry = call(["--dry-run", "--json"]),
        dryUnchanged = before === (await fs.readFile(library, "utf8")),
        apply = call([]),
        after = await fs.readFile(library, "utf8"),
        fileUnchanged = original === (await fs.readFile(file, "utf8")),
        rows = JSON.parse(after).prompts,
        diagnostic = dry.error + " " + apply.error;
      let passed = dryUnchanged && fileUnchanged;
      if (f.bad)
        passed &&=
          dry.status !== 0 &&
          apply.status !== 0 &&
          before === after &&
          f.positions.every((i) =>
            new RegExp("\\b" + i + "\\b").test(diagnostic),
          ) &&
          diagnostic.toLowerCase().includes(f.token.toLowerCase()) &&
          /copy|original/i.test(diagnostic) &&
          !diagnostic.includes("\u0007") &&
          diagnostic.includes("\\n\\u0007") &&
          diagnostic.split("\n").filter((l) => l.includes("share ID"))
            .length === 2;
      else
        passed &&=
          dry.status === 0 &&
          apply.status === 0 &&
          rows.length === (mode === "replace" ? 2 : 3) &&
          JSON.stringify(rows.find((p) => p.id === "one").aliases) ===
            JSON.stringify(
              f.prompts[0].aliases.map((a) =>
                a.startsWith("/") ? a : "/" + a,
              ),
            );
      results.push({
        name: f.name + " " + mode,
        passed,
        observed: {
          dry,
          apply,
          dryUnchanged,
          fileUnchanged,
          libraryUnchanged: before === after,
          storedIds: rows.map((p) => p.id),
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
      failures: results.filter((r) => !r.passed).map((r) => r.name),
    }),
  );
} finally {
  await fs.rm(temp, { recursive: true, force: true });
}
