import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { spawnSync, execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const source = path.resolve(process.argv[2] || process.cwd());
const require = createRequire(path.join(source, "package.json"));
const { build } = require("esbuild");
const directory = fs.mkdtempSync(
  path.join(os.tmpdir(), "promptdeck-strict-evaluation-"),
);
const libraryPath = path.join(directory, "library.json");
const emptyVarsPath = path.join(directory, "empty.json");
const cliPath = path.join(directory, "cli.mjs");
const runPath = path.join(directory, "run.mjs");

const scenarios = [
  {
    name: "missing values print",
    args: ["print", "/required", "--strict"],
    code: 1,
    output: "",
    error: "needed",
  },
  {
    name: "missing values copy",
    args: ["copy", "/required", "--strict"],
    code: 1,
    output: "",
    error: "needed",
  },
  {
    name: "raw print",
    args: ["print", "/required"],
    code: 0,
    output: "Required {{needed}} and {{second}}",
  },
  {
    name: "raw copy",
    args: ["copy", "/required"],
    code: 0,
    output: "Required {{needed}} and {{second}}",
  },
  {
    name: "partial values",
    args: ["print", "/required", "--var", "needed=given", "--strict"],
    code: 1,
    output: "",
    error: "second",
  },
  {
    name: "complete values print",
    args: [
      "print",
      "/required",
      "--var",
      "needed=given",
      "--var",
      "second=two",
      "--strict",
    ],
    code: 0,
    output: "Required given and two",
  },
  {
    name: "complete values copy",
    args: [
      "copy",
      "/required",
      "--var",
      "needed=given",
      "--var",
      "second=two",
      "--strict",
    ],
    code: 0,
    output: "Required given and two",
  },
  {
    name: "explicit empty required value",
    args: [
      "print",
      "/required",
      "--var",
      "needed=",
      "--var",
      "second=two",
      "--strict",
    ],
    code: 1,
    output: "",
    error: "needed",
  },
  {
    name: "empty vars object",
    args: ["print", "/required", "--vars", "{emptyVars}", "--strict"],
    code: 1,
    output: "",
    error: "needed",
  },
  {
    name: "plain strict",
    args: ["print", "/plain", "--strict"],
    code: 0,
    output: "No variables.",
  },
  {
    name: "variant missing values",
    args: ["print", "/required:other", "--strict"],
    code: 1,
    output: "",
    error: "fresh",
  },
  {
    name: "variant complete values",
    args: ["print", "/required:other", "--var", "fresh=new", "--strict"],
    code: 0,
    output: "Variant new",
  },
  {
    name: "historical version missing values",
    args: ["print", "/required:v2", "--strict"],
    code: 1,
    output: "",
    error: "historical",
  },
  {
    name: "default print",
    args: ["print", "/default", "--strict"],
    code: 0,
    output: "Default preset value",
  },
  {
    name: "default copy",
    args: ["copy", "/default", "--strict"],
    code: 0,
    output: "Default preset value",
  },
  {
    name: "optional print",
    args: ["print", "/optional", "--strict"],
    code: 0,
    output: "Optional ",
  },
  {
    name: "optional copy",
    args: ["copy", "/optional", "--strict"],
    code: 0,
    output: "Optional ",
  },
  {
    name: "malformed variable",
    args: ["print", "/required", "--var", "invalid", "--strict"],
    code: 1,
    output: "",
    error: "Use --var name=value",
  },
];

try {
  await build({
    entryPoints: [path.join(source, "src/cli/index.ts")],
    outfile: cliPath,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
  });
  await build({
    entryPoints: [path.join(source, "src/cli/run.ts")],
    outfile: runPath,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
  });
  const { run, createDefaultIO } = await import(pathToFileURL(runPath));
  const setup = createDefaultIO();
  const library = setup.createLibrary(libraryPath);
  library.addPrompt({
    command: "/required",
    content: "Required {{needed}} and {{second}}",
  });
  library.addPrompt({ command: "/plain", content: "No variables." });
  library.addPrompt({ command: "/default", content: "Default {{preset}}" });
  library.addPrompt({ command: "/optional", content: "Optional {{extra}}" });
  const state = library.store.load();
  const required = state.prompts.find(
    (prompt) => prompt.command === "/required",
  );
  required.versions.push({
    id: "v2",
    promptId: required.id,
    label: "Historical",
    content: "Historical {{historical}}",
    changelog: "Fixture",
    createdAt: "2026-01-01T00:00:00Z",
    createdBy: "local user",
  });
  required.variants.push({
    id: "other",
    promptId: required.id,
    name: "Different variables",
    suffix: "other",
    content: "Variant {{fresh}}",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  });
  state.prompts.find(
    (prompt) => prompt.command === "/default",
  ).variables.preset.defaultValue = "preset value";
  state.prompts.find(
    (prompt) => prompt.command === "/optional",
  ).variables.extra.required = false;
  library.store.write(state);
  fs.writeFileSync(emptyVarsPath, "{}");
  const results = [];

  for (const scenario of scenarios) {
    const args = scenario.args.map((argument) =>
      argument === "{emptyVars}" ? emptyVarsPath : argument,
    );
    args.push("--library", libraryPath);
    const copies = [];
    const messages = [];
    let code, output, errors;
    const usageBefore = library
      .list()
      .reduce((total, prompt) => total + prompt.usageCount, 0);
    if (args[0] === "copy") {
      const io = createDefaultIO({
        stdout: (text) => messages.push(text),
        stderr: (text) => messages.push(text),
        clipboardAvailable: () => true,
        copy: (text) => {
          copies.push(text);
          return { ok: true };
        },
      });
      code = await run(args, io);
      output = copies.join("\n");
      errors = messages.join("\n");
    } else {
      const child = spawnSync(process.execPath, [cliPath, ...args], {
        encoding: "utf8",
      });
      if (child.error) throw child.error;
      code = child.status;
      output = child.stdout.replace(/\n$/, "");
      errors = child.stderr;
    }
    const usageAfter = library
      .list()
      .reduce((total, prompt) => total + prompt.usageCount, 0);
    const copiesAllowed =
      args[0] !== "copy" ||
      (scenario.code === 0 ? copies.length === 1 : copies.length === 0);
    const usageExpected =
      usageBefore + (args[0] === "copy" && scenario.code === 0 ? 1 : 0);
    results.push({
      name: scenario.name,
      args: scenario.args,
      passed:
        code === scenario.code &&
        output === scenario.output &&
        (!scenario.error || errors.includes(scenario.error)) &&
        copiesAllowed &&
        usageAfter === usageExpected,
      code,
      output,
      errors: errors.trim(),
      copies,
      usageBefore,
      usageAfter,
    });
  }

  const report = {
    kind: "promptdeck-cli-strict-v1",
    evidenceType: "synthetic",
    sourceRevision: execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: source,
      encoding: "utf8",
    }).trim(),
    sourceSha256: createHash("sha256")
      .update(fs.readFileSync(path.join(source, "src/cli/run.ts")))
      .digest("hex"),
    scenariosSha256: createHash("sha256")
      .update(JSON.stringify(scenarios))
      .digest("hex"),
    node: process.version,
    measuredAt: new Date().toISOString(),
    passed: results.filter((result) => result.passed).length,
    total: results.length,
    results,
  };
  const json = JSON.stringify(report, null, 2) + "\n";
  if (process.argv[3]) fs.writeFileSync(path.resolve(process.argv[3]), json);
  console.log(json);
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
