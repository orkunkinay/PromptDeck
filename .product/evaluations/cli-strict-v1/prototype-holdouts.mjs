import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const root = path.resolve(process.argv[2] || process.cwd());
const require = createRequire(path.join(root, "package.json"));
const { build } = require("esbuild");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "promptdeck-variable-keys-"));
const cli = path.join(directory, "cli.mjs");
const library = path.join(directory, "library.json");
const valuesFile = path.join(directory, "values.json");
const scenarios = [];
const names = ["constructor", "toString", "__proto__"];

try {
  await build({
    entryPoints: [path.join(root, "src/cli/index.ts")], outfile: cli,
    bundle: true, platform: "node", format: "esm", target: "node20"
  });
  const run = (args) => {
    const child = spawnSync(process.execPath, [cli, ...args, "--library", library], { encoding: "utf8" });
    if (child.error) throw child.error;
    return { code: child.status, stdout: child.stdout, stderr: child.stderr.trim() };
  };
  for (const name of names) {
    const command = "/key-" + name.toLowerCase().replaceAll("_", "-");
    const added = run(["add", command, "--content", "Value {{" + name + "}}"]);
    if (added.code !== 0) throw new Error(added.stderr);
    scenarios.push({
      name: name + " missing", args: ["print", command, "--strict"],
      expected: { code: 1, stdout: "", error: name }
    });
    scenarios.push({
      name: name + " explicit flag", args: ["print", command, "--strict", "--var", name + "=safe"],
      expected: { code: 0, stdout: "Value safe\n" }
    });
  }
  fs.writeFileSync(valuesFile, '{"constructor":"ctor","toString":"text","__proto__":"proto"}');
  const added = run(["add", "/all-keys", "--content", "{{constructor}}/{{toString}}/{{__proto__}}"]);
  if (added.code !== 0) throw new Error(added.stderr);
  scenarios.push({
    name: "all explicit JSON keys", args: ["print", "/all-keys", "--strict", "--vars", "{valuesFile}"],
    expected: { code: 0, stdout: "ctor/text/proto\n" }
  });

  const results = scenarios.map((scenario) => {
    const actual = run(scenario.args.map((argument) => argument === "{valuesFile}" ? valuesFile : argument));
    return {
      ...scenario, actual,
      passed: actual.code === scenario.expected.code && actual.stdout === scenario.expected.stdout &&
        (!scenario.expected.error || actual.stderr.includes(scenario.expected.error))
    };
  });
  const report = {
    kind: "promptdeck-cli-variable-key-holdouts-v1", evidenceType: "synthetic",
    sourceSha256: createHash("sha256").update(fs.readFileSync(path.join(root, "src/shared/promptCompiler/compiler.ts"))).digest("hex"),
    scenariosSha256: createHash("sha256").update(JSON.stringify(scenarios)).digest("hex"),
    measuredAt: new Date().toISOString(), node: process.version,
    passed: results.filter((result) => result.passed).length, total: results.length, results
  };
  const json = JSON.stringify(report, null, 2) + "\n";
  if (process.argv[3]) fs.writeFileSync(path.resolve(process.argv[3]), json);
  console.log(json);
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
