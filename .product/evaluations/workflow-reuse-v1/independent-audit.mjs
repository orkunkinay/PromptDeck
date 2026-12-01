import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const input = "/tmp/promptdeck-workflow-counterbalanced.json",
  r = JSON.parse(fs.readFileSync(input)),
  hash = (x) => createHash("sha256").update(x).digest("hex"),
  checks = [];
const check = (name, fn) => {
  try {
    fn();
    checks.push({ name, passed: true });
  } catch (e) {
    checks.push({ name, passed: false, error: String(e) });
  }
};
const control = r.workflows.find((w) => w.kind === "control"),
  candidate = r.workflows.find((w) => w.kind === "candidate");
check("Completed control-first pair", () => {
  assert.equal(r.completed, true);
  assert.deepEqual(r.processOrder, ["control", "candidate"]);
});
check("Same archived source and stable actual tracked bytes", () => {
  assert.equal(
    hash(
      execFileSync("git", ["archive", r.revision], {
        maxBuffer: 64 * 1024 * 1024,
      }),
    ),
    r.archiveSha256,
  );
  const files = execFileSync("git", [
    "ls-tree",
    "-rz",
    "--name-only",
    r.revision,
  ])
    .toString()
    .split("\0")
    .filter(Boolean);
  for (const w of r.workflows) {
    const actual = hash(
      JSON.stringify(
        files.map((file) => ({
          file,
          sha256: hash(fs.readFileSync(path.join(w.source, file))),
        })),
      ),
    );
    assert.equal(actual, w.sourceInputBefore);
    assert.equal(actual, w.sourceInputAfter);
  }
  assert.equal(candidate.sourceInputBefore, control.sourceInputBefore);
});
check("Exact retained gates and only duplicate build omitted", () => {
  assert.deepEqual(
    candidate.commands.map((c) => c.id),
    [
      "typecheck",
      "unit",
      "cli-package-build",
      "vscode-typecheck",
      "vscode-build",
      "v1",
      "package-policy",
      "e2e",
    ],
  );
  assert.deepEqual(
    candidate.commands.map((c) => c.id),
    control.commands.filter((c) => c.id !== "duplicate-build").map((c) => c.id),
  );
  for (const w of r.workflows)
    for (const c of w.commands) {
      assert.equal(c.exitCode, 0);
      assert.ok(fs.readFileSync(c.log, "utf8").length > 0);
    }
});
check("Unit and browser counts preserved", () => {
  for (const w of r.workflows) {
    assert.equal(
      w.commands.find((c) => c.id === "unit").counts,
      "Tests  217 passed | 6 skipped (223)",
    );
    assert.match(w.commands.find((c) => c.id === "e2e").counts, /^12 passed/);
  }
});
check("Frozen product outputs and known failure retained", () => {
  assert.deepEqual(candidate.product, control.product);
  assert.deepEqual(candidate.product.summary, {
    searchPassed: 9,
    searchTotal: 10,
    cliPassed: 4,
    cliTotal: 4,
    browserPassed: 6,
    browserTotal: 6,
  });
  assert.equal(
    candidate.product.search.find((x) => x.id === "body-memory").passed,
    false,
  );
  assert.deepEqual(candidate.product.performanceCoverage, [
    { size: 100, repeats: 30 },
    { size: 1000, repeats: 30 },
    { size: 5000, repeats: 30 },
  ]);
});
check("Full recorded raw and prepared entries and modes match", () => {
  assert.deepEqual(
    control.snapshots.preSuiteRawDist,
    control.snapshots.postSuiteRawDist,
  );
  assert.deepEqual(
    candidate.snapshots.postSuiteRawDist,
    control.snapshots.postSuiteRawDist,
  );
  assert.equal(candidate.snapshots.postSuiteRawDist.entries.length, 29);
  assert.equal(candidate.snapshots.validatedDist.entries.length, 25);
  assert.deepEqual(
    candidate.snapshots.validatedDist,
    control.snapshots.validatedDist,
  );
  for (const w of r.workflows)
    assert.deepEqual(w.snapshots.afterE2E, w.snapshots.validatedDist);
});
check(
  "Actual prepared, CLI and VSCode files still match recorded bytes/modes",
  () => {
    for (const w of r.workflows) {
      for (const [base, entries] of [
        [path.join(w.source, "dist"), w.snapshots.afterE2E.entries],
        [
          path.join(w.source, "extensions/vscode/dist"),
          w.snapshots.vscode.entries,
        ],
      ])
        for (const e of entries) {
          const f = path.join(base, e.file),
            st = fs.statSync(f);
          assert.equal(st.size, e.bytes);
          assert.equal(st.mode & 0o777, e.mode);
          assert.equal(hash(fs.readFileSync(f)), e.sha256);
        }
      const cli = path.join(w.source, "bin/promptdeck.mjs");
      assert.equal(hash(fs.readFileSync(cli)), w.snapshots.cli.sha256);
      assert.equal(fs.statSync(cli).mode & 0o777, w.snapshots.cli.mode);
    }
    assert.deepEqual(candidate.snapshots.cli, control.snapshots.cli);
    assert.deepEqual(candidate.snapshots.vscode, control.snapshots.vscode);
  },
);
const report = {
  input,
  revision: r.revision,
  checks,
  passed: checks.filter((c) => c.passed).length,
  total: checks.length,
  limits: [
    "No new heavy gates launched",
    "Raw pre-policy artifact bytes independently compared as recorded manifests; removed files no longer live",
    "Elapsed differences diagnostic only; no speed improvement inferred",
    "Native VSCode hosts and targeted behavioral probes remain separate requirements for relevant changes",
  ],
};
fs.writeFileSync(
  "/tmp/pd-independent-workflow-audit.json",
  JSON.stringify(report, null, 2),
);
console.log(JSON.stringify(report, null, 2));
