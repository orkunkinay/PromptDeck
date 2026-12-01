import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const [cli, source] = process.argv.slice(2);
const runner = fileURLToPath(new URL("./run.mjs", import.meta.url));
const run = spawnSync(process.execPath, [runner, cli, source], {
  encoding: "utf8",
});
if (run.status !== 0) throw new Error(run.stderr || "Fixture runner failed");
const raw = JSON.parse(run.stdout);

function activeVersion(prompt) {
  return prompt.versions.find(({ id }) => id === prompt.defaultVersionId);
}

function effectiveDefinitions(prompt) {
  const content = activeVersion(prompt).content;
  const names = new Set(
    Array.from(
      content.matchAll(/\{\{([a-zA-Z0-9_-]+)\}\}/gu),
      (match) => match[1],
    ),
  );
  return [...names].sort().map((name) => {
    const stored = prompt.variables[name];
    const kind =
      stored?.inputKind ??
      (!stored && /text|context/u.test(name) ? "textarea" : "text");
    return {
      name,
      required: stored?.required !== false,
      kind,
      defaultValue: stored?.defaultValue ?? null,
      options: kind === "select" ? (stored?.options ?? []) : [],
      recentValues: stored?.recentValues ?? [],
    };
  });
}

function expectedStrict(prompt, definitions) {
  const missing = new Set();
  const values = new Map(
    definitions.map((definition) => [definition.name, definition]),
  );
  const rendered = activeVersion(prompt).content.replace(
    /\{\{([a-zA-Z0-9_-]+)\}\}/gu,
    (_token, name) => {
      const definition = values.get(name);
      if (!definition.defaultValue && definition.required) missing.add(name);
      return definition.defaultValue ?? "";
    },
  );
  return { missing: [...missing], rendered: rendered.trimEnd() };
}

function initialPrompt(name) {
  try {
    return JSON.parse(
      readFileSync(join(raw.directory, `${name}-local.json`), "utf8"),
    ).data.prompts[0];
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return JSON.parse(
      readFileSync(join(raw.directory, "original.json"), "utf8"),
    ).data.prompts[0];
  }
}

try {
  const results = raw.results.map((scenario) => {
    const local = initialPrompt(scenario.name);
    const persisted = JSON.parse(
      readFileSync(
        join(raw.directory, `${scenario.name}-${scenario.mode}.json`),
        "utf8",
      ),
    ).prompts[0];
    const historyMerge = scenario.category === "compatible-history";
    const unchanged = scenario.category === "ordinary-control";
    const conflict = !historyMerge && !unchanged;
    const skip = conflict && scenario.mode === "merge-safe";
    const replaced = conflict && scenario.mode === "merge-update";
    const expected = historyMerge || replaced ? scenario.incoming : local;
    const expectedDefinitions = effectiveDefinitions(expected);
    const observedDefinitions = effectiveDefinitions(persisted);
    const strict = expectedStrict(expected, expectedDefinitions);
    const planned =
      scenario.preview.status === 0
        ? JSON.parse(scenario.preview.stdout)
        : null;
    const checks = {
      previewCounts:
        planned?.conflictCount === Number(conflict) &&
        planned.unchangedPromptCount === Number(unchanged) &&
        planned.mergedPromptCount === Number(historyMerge) &&
        planned.newPromptCount === 0,
      previewIsNonmutating: scenario.dryRunUnchanged,
      applicationCounts:
        scenario.apply.status === 0 &&
        scenario.apply.stderr.includes(
          ` ${Number(replaced)} replaced, ${Number(skip)} skipped.`,
        ) &&
        scenario.apply.stderr.includes(` ${Number(historyMerge)} merged,`),
      versionsAndDefault:
        persisted.defaultVersionId === expected.defaultVersionId &&
        JSON.stringify(
          persisted.versions.map(({ id, content }) => [id, content]),
        ) ===
          JSON.stringify(
            expected.versions.map(({ id, content }) => [id, content]),
          ),
      effectiveDefinitions:
        JSON.stringify(observedDefinitions) ===
        JSON.stringify(expectedDefinitions),
      strictExecution: strict.missing.length
        ? scenario.print.status !== 0 &&
          scenario.print.stdout === "" &&
          strict.missing.every((name) => scenario.print.stderr.includes(name))
        : scenario.print.status === 0 &&
          scenario.print.stdout === strict.rendered,
    };
    return {
      name: scenario.name,
      category: scenario.category,
      mode: scenario.mode,
      checks,
      passed: Object.values(checks).every(Boolean),
      summary: planned,
      receipt: scenario.apply.stderr,
      observedDefinitions,
      expectedDefinitions,
      strict: {
        status: scenario.print.status,
        stdout: scenario.print.stdout,
        stderr: scenario.print.stderr,
      },
    };
  });
  console.log(
    JSON.stringify(
      {
        evidenceType: "synthetic",
        sourceRevision: source,
        node: process.version,
        passed: results.filter(({ passed }) => passed).length,
        total: results.length,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  rmSync(raw.directory, { recursive: true, force: true });
}
