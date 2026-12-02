import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";

const repository = path.resolve(process.argv[2] || process.cwd());
const revision = execFileSync("git", ["rev-parse", process.argv[3] || "HEAD"], {
  cwd: repository,
  encoding: "utf8"
}).trim();
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "promptdeck-library-option-"));
const source = path.join(temporary, "source");
fs.mkdirSync(source);
const archive = path.join(temporary, "source.tar");
const archiveDescriptor = fs.openSync(archive, "w");
try {
  execFileSync("git", ["archive", revision], {
    cwd: repository,
    stdio: ["ignore", archiveDescriptor, "pipe"]
  });
} finally {
  fs.closeSync(archiveDescriptor);
}
execFileSync("tar", ["-xf", archive, "-C", source]);
fs.symlinkSync(path.join(repository, "node_modules"), path.join(source, "node_modules"), "dir");
execFileSync(process.execPath, [path.join(source, "scripts/build-cli.mjs")], {
  cwd: source,
  stdio: "pipe"
});
const binary = path.join(source, "bin/promptdeck.mjs");
const digest = value => createHash("sha256").update(value).digest("hex");
const normalizePath = value => value.replaceAll(temporary, "${TEMP}");

function snapshot(file) {
  if (!fs.existsSync(file)) return { exists: false };
  const bytes = fs.readFileSync(file);
  return { exists: true, sha256: digest(bytes), utf8: bytes.toString("utf8") };
}

function execute(args, fixture, input = "") {
  const execution = spawnSync(process.execPath, [binary, ...args], {
    cwd: fixture,
    env: { ...process.env, PROMPTDECK_LIBRARY: path.join(fixture, "fallback.json") },
    input,
    encoding: "utf8",
    timeout: 10000
  });
  if (execution.error) throw execution.error;
  return {
    args: args.map(normalizePath),
    input,
    status: execution.status,
    signal: execution.signal,
    stdout: normalizePath(execution.stdout),
    stderr: normalizePath(execution.stderr)
  };
}

const cases = [
  { name: "explicit-separated", target: "explicit.json", args: ["rm", "/victim", "--library", "@explicit", "--yes"] },
  { name: "explicit-equals", target: "explicit.json", args: ["rm", "/victim", "--library=@explicit", "--yes"] },
  { name: "omitted-option-env-fallback", target: "fallback.json", args: ["rm", "/victim", "--yes"] },
  { name: "equals-dash-filename", target: "-named-library.json", args: ["rm", "/victim", "--library=-named-library.json", "--yes"] },
  { name: "separated-dash-filename", args: ["rm", "/victim", "--library", "-named-library.json", "--yes"] },
  { name: "missing-final-value", args: ["rm", "/victim", "--yes", "--library"] },
  { name: "missing-before-flag", args: ["rm", "/victim", "--library", "--yes"] },
  { name: "empty-separated-value", args: ["rm", "/victim", "--library", "", "--yes"] },
  { name: "empty-equals-value", args: ["rm", "/victim", "--library=", "--yes"] },
  { name: "repeated-valid-last-wins", target: "second.json", args: ["rm", "/victim", "--library", "@explicit", "--library", "@second", "--yes"] },
  { name: "repeated-final-missing", args: ["rm", "/victim", "--library", "@explicit", "--library", "--yes"] },
  { name: "repeated-earlier-missing", target: "explicit.json", args: ["rm", "/victim", "--library", "--library", "@explicit", "--yes"] },
  { name: "repeated-earlier-empty", target: "explicit.json", args: ["rm", "/victim", "--library=", "--library", "@explicit", "--yes"] },
  { name: "first-use-missing-target", absent: true, args: ["add", "/captured", "--library", "--content", "Synthetic capture"] },
  { name: "first-use-empty-target", absent: true, args: ["add", "/captured", "--library=", "--content", "Synthetic capture"] }
];

const receipts = [];
for (const test of cases) {
  const fixture = path.join(temporary, test.name);
  fs.mkdirSync(fixture);
  const files = ["fallback.json", "explicit.json", "second.json", "-named-library.json"];
  const setup = test.absent ? "No library files exist" : "Four valid synthetic one-record libraries";
  if (!test.absent) {
    for (const file of files) {
      const content = `Synthetic owner in ${file}`;
      const timestamp = "2026-01-01T00:00:00.000Z";
      const library = {
        kind: "promptdeck.library",
        schemaVersion: 1,
        updatedAt: timestamp,
        settings: {
          schemaVersion: 1, theme: "system", trigger: ";;", insertionMode: "prefer-direct",
          disabledHosts: [], favoritePromptIdsByHost: {}, rememberVariableValues: true,
          telemetryEnabled: false
        },
        prompts: [{
          id: "victim", title: "Synthetic victim", command: "/victim", aliases: [], tags: [],
          description: "Synthetic target-ownership fixture", body: content,
          defaultVersionId: "v1", variants: [], variables: {},
          versions: [{
            id: "v1", promptId: "victim", label: "Original", content,
            changelog: "Fixture setup", createdAt: timestamp, createdBy: "local user", isDefault: true
          }],
          createdAt: timestamp, updatedAt: timestamp, usageCount: 0
        }]
      };
      fs.writeFileSync(path.join(fixture, file), `${JSON.stringify(library, null, 2)}\n`);
    }
  }
  const before = Object.fromEntries(files.map(file => [file, snapshot(path.join(fixture, file))]));
  const args = test.args.map(argument => argument
    .replace("@explicit", path.join(fixture, "explicit.json"))
    .replace("@second", path.join(fixture, "second.json")));
  const action = execute(args, fixture);
  const after = Object.fromEntries(files.map(file => [file, snapshot(path.join(fixture, file))]));
  const changed = files.filter(file => before[file].sha256 !== after[file].sha256);
  receipts.push({ name: test.name, expectedTargetWhenValid: test.target || null, setup, before, action, after, changed });
}

const contentCases = [
  { name: "dash-content-separated", args: ["add", "/captured", "--content", "- Read the diff.\n- Report defects."] },
  { name: "dash-content-equals", args: ["add", "/captured", "--content=- Read the diff.\n- Report defects."] },
  { name: "dash-content-stdin", args: ["add", "/captured"], input: "- Read the diff.\n- Report defects." },
  { name: "missing-content", args: ["add", "/captured", "--content"] },
  { name: "missing-file", args: ["add", "/captured", "--file"] },
  { name: "explicit-empty-content", args: ["add", "/captured", "--content="] }
];
const captureReceipts = [];
for (const test of contentCases) {
  const fixture = path.join(temporary, test.name);
  fs.mkdirSync(fixture);
  const action = execute(test.args, fixture, test.input || "");
  const library = snapshot(path.join(fixture, "fallback.json"));
  const record = library.exists ? JSON.parse(library.utf8).prompts.find(prompt => prompt.command === "/captured") : null;
  const content = record?.versions.find(version => version.id === record.defaultVersionId)?.content;
  captureReceipts.push({ name: test.name, action, library, capturedContent: content ?? null });
}

const report = {
  kind: "synthetic-cli-library-option-discovery-v1",
  revision,
  binarySha256: digest(fs.readFileSync(binary)),
  nodeVersion: process.version,
  platform: process.platform,
  architecture: process.arch,
  environment: {
    PROMPTDECK_LIBRARY: "${TEMP}/${CASE}/fallback.json",
    stdin: "Explicitly supplied empty bytes except the identified stdin content control",
    cwd: "${TEMP}/${CASE}",
    source: "git archive of the recorded revision, built by scripts/build-cli.mjs",
    pathNormalization: "Temporary path prefixes are replaced by ${TEMP}; snapshot bytes are unchanged."
  },
  receipts,
  separateCaptureObservation: captureReceipts
};
const serialized = `${JSON.stringify(report, null, 2)}\n`;
if (process.argv[4]) fs.writeFileSync(path.resolve(process.argv[4]), serialized);
else process.stdout.write(serialized);
fs.rmSync(temporary, { recursive: true, force: true });
