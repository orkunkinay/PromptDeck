import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(process.argv[2] || process.cwd());
const code =
  process.argv[3] ||
  (process.platform === "darwin"
    ? "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"
    : "code");
const output = path.resolve(
  process.argv[4] || path.join(here, "vscode-latest.json"),
);
const temporary = fs.mkdtempSync(
  path.join(os.tmpdir(), "promptdeck-vscode-evaluation-"),
);
let result;
try {
  fs.mkdirSync(path.join(temporary, "data", "User"), { recursive: true });
  fs.writeFileSync(
    path.join(temporary, "data", "User", "settings.json"),
    JSON.stringify({
      "workbench.startupEditor": "none",
      "update.mode": "none",
      "telemetry.telemetryLevel": "off",
      "extensions.ignoreRecommendations": true,
    }),
  );
  const probeOutput = path.join(temporary, "result.json");
  const run = spawnSync(
    code,
    [
      "--user-data-dir",
      path.join(temporary, "data"),
      "--extensions-dir",
      path.join(temporary, "extensions"),
      `--extensionDevelopmentPath=${path.join(repo, "extensions", "vscode")}`,
      `--extensionTestsPath=${path.join(here, "vscode-host-probe.cjs")}`,
      "--skip-welcome",
      "--skip-release-notes",
      "--disable-updates",
      "--new-window",
      "--wait",
    ],
    {
      env: {
        ...process.env,
        PROMPTDECK_LIBRARY: path.join(temporary, "library.json"),
        PROMPTDECK_PROBE_RESULT: probeOutput,
      },
      stdio: "inherit",
      timeout: 60000,
    },
  );
  result = fs.existsSync(probeOutput)
    ? JSON.parse(fs.readFileSync(probeOutput, "utf8"))
    : {
        passed: false,
        error: run.error?.message || "Extension host produced no result.",
      };
  result.evidenceType = "synthetic";
  result.measuredAt = new Date().toISOString();
  result.sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: repo,
    encoding: "utf8",
  }).trim();
  result.sourceHashes = {};
  for (const file of [
    "extensions/vscode/src/extension.ts",
    "extensions/vscode/src/promptDocumentProvider.ts",
  ]) {
    result.sourceHashes[file] = createHash("sha256")
      .update(fs.readFileSync(path.join(repo, file)))
      .digest("hex");
  }
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ output, result }, null, 2));
process.exitCode = result.passed ? 0 : 1;
