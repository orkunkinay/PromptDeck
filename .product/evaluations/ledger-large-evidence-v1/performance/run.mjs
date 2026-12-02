import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";

const [baseline, candidate, output, window] = process.argv.slice(2);
if (!baseline || !candidate || !output || window !== "dedicated") {
  throw new Error("Usage: run.mjs BASELINE_REVISION CANDIDATE_REVISION OUTPUT dedicated");
}
const healthy = "a4cbc30";
const checkpointPath = ".product/rsi/state.json";
const checkerPath = "scripts/product-rsi.mjs";
const samplePairs = 6;
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (cwd, ...args) => execFileSync("git", args, { cwd });
const repository = process.cwd();
const revision = (ref) => git(repository, "rev-parse", "--verify", `${ref}^{commit}`).toString().trim();
const healthyRevision = revision(healthy);
const healthyBytes = git(repository, "show", `${healthyRevision}:${checkpointPath}`);
const objects = git(repository, "rev-parse", "--path-format=absolute", "--git-path", "objects").toString().trim();
const root = mkdtempSync(join(tmpdir(), "pd-ledger-size-perf-"));

function fixture(variant, ref) {
  const cwd = join(root, variant);
  mkdirSync(cwd);
  git(cwd, "init", "--quiet");
  writeFileSync(join(cwd, ".git/objects/info/alternates"), `${objects}\n`);
  git(cwd, "update-ref", "HEAD", healthyRevision);
  git(cwd, "read-tree", healthyRevision);
  mkdirSync(join(cwd, ".product/rsi"), { recursive: true });
  mkdirSync(join(cwd, "scripts"));
  writeFileSync(join(cwd, checkpointPath), healthyBytes);
  const sourceRevision = revision(ref);
  const source = git(repository, "show", `${sourceRevision}:${checkerPath}`);
  writeFileSync(join(cwd, checkerPath), source);
  return { variant, cwd, sourceRevision, sourceSha256: sha(source), indexSha256: sha(readFileSync(join(cwd, ".git/index"))) };
}

function measure(fixture) {
  const { variant, cwd, indexSha256 } = fixture;
  const command = [process.execPath, checkerPath, "check"];
  const memoryArgs = process.platform === "darwin" ? ["-l"] : ["-f", "rssKiB=%M"];
  const began = performance.now();
  const result = spawnSync("/usr/bin/time", [...memoryArgs, ...command], {
    cwd, encoding: "utf8", maxBuffer: 1024 * 1024, timeout: 15_000
  });
  const ms = performance.now() - began;
  const rss = process.platform === "darwin"
    ? Number(result.stderr?.match(/^\s*(\d+)\s+maximum resident set size/m)?.[1])
    : Number(result.stderr?.match(/^rssKiB=(\d+)$/m)?.[1]) * 1024;
  const checks = {
    exit: result.status === 0 && result.stdout?.trim() === "Ledger checks passed.",
    memoryAvailable: Number.isFinite(rss) && rss > 0,
    stateExact: readFileSync(join(cwd, checkpointPath)).equals(healthyBytes),
    refExact: git(cwd, "rev-parse", "HEAD").toString().trim() === healthyRevision,
    indexExact: sha(readFileSync(join(cwd, ".git/index"))) === indexSha256
  };
  return { variant, ms, rss, checks, status: result.status, stdout: result.stdout, stderr: result.stderr, error: result.error?.message };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
}

const report = { kind: "Synthetic exact healthy ledger resource comparison", platform: process.platform, node: process.version,
  healthyRevision, healthySha256: sha(healthyBytes), order: "alternating paired", pairs: [] };
try {
  const before = fixture("baseline", baseline);
  const after = fixture("candidate", candidate);
  report.sources = [before, after].map(({ variant, sourceRevision, sourceSha256 }) => ({ variant, sourceRevision, sourceSha256 }));
  for (let pair = 0; pair < samplePairs; ++pair) {
    report.pairs.push((pair % 2 ? [after, before] : [before, after]).map(measure));
  }
  const results = report.pairs.flat();
  report.medians = Object.fromEntries([before, after].map(({ variant }) => {
    const subset = results.filter((result) => result.variant === variant);
    return [variant, { ms: median(subset.map((sample) => sample.ms)), rss: median(subset.map((sample) => sample.rss)) }];
  }));
  const { baseline: a, candidate: b } = report.medians;
  report.pass = results.every((result) => Object.values(result.checks).every(Boolean)) &&
    b.ms <= a.ms + Math.max(a.ms * .20, 35) && b.rss <= a.rss + 8 * 1024 * 1024;
} catch (error) {
  report.error = error.message;
  report.pass = false;
} finally {
  rmSync(root, { recursive: true, force: true });
  writeFileSync(resolve(output), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
}
if (!report.pass) process.exitCode = 1;
console.log(JSON.stringify({ medians: report.medians, pass: report.pass, error: report.error }));
