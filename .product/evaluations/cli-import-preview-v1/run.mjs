import { spawn, execFile } from "node:child_process";
import { promisify, isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE FULL_REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), bundle = path.join(source, "bin/promptdeck.mjs"), here = path.dirname(fileURLToPath(import.meta.url));
const temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-import-preview-fixed-"));
const scenarioBytes = await fs.readFile(path.join(here, "scenarios.json")), spec = JSON.parse(scenarioBytes);
const results = [], children = new Set();
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const exists = file => fs.access(file).then(() => true, () => false);
const json = file => fs.readFile(file, "utf8").then(JSON.parse);
let currentScenario = "fixture-preparation";
async function tree(directory, prefix = "") {
  if (!(await exists(directory))) return [];
  const result = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const relative = path.join(prefix, entry.name), file = path.join(directory, entry.name);
    result.push({ path: relative, directory: entry.isDirectory(), ...(entry.isFile() ? { sha256: hash(await fs.readFile(file)), bytes: (await fs.stat(file)).size } : {}) });
    if (entry.isDirectory()) result.push(...await tree(file, relative));
  }
  return result;
}
function cli(library, args, configured = false) {
  const child = spawn(process.execPath, [bundle, ...args, ...(configured ? [] : ["--library", library])], {
    env: { ...process.env, PROMPTDECK_LIBRARY: configured ? "" : library, ...(configured ? { PROMPTDECK_HOME: path.dirname(library) } : {}) },
    cwd: temporary, stdio: ["ignore", "pipe", "pipe"]
  });
  children.add(child);
  const stdout = [], stderr = [];
  child.stdout.on("data", chunk => stdout.push(chunk)); child.stderr.on("data", chunk => stderr.push(chunk));
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status, signal) => { children.delete(child); resolve({ args, configured, status, signal, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8") }); });
  });
}
const matchingSummary = (actual, expected) => Object.entries(expected).every(([key, value]) => actual?.[key] === value);
const textSummary = text => {
  const fields = { "prompts in backup": "promptCount", new: "newPromptCount", "merged (added versions)": "mergedPromptCount", unchanged: "unchangedPromptCount", conflicts: "conflictCount", "conflicts newer locally": "newerLocalCount" };
  return Object.fromEntries([...text.matchAll(/^\s*(prompts in backup|new|merged \(added versions\)|unchanged|conflicts|conflicts newer locally):\s*(\d+)/gm)].map(match => [fields[match[1]], Number(match[2])]));
};
const stableAuthored = value => {
  if (Array.isArray(value)) return value.map(stableAuthored);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([key]) => !["createdAt", "updatedAt", "useCount", "usageCount"].includes(key)).map(([key, entry]) => [key, stableAuthored(entry)]));
  return value;
};
try {
  const seeded = path.join(temporary, "fixture-library.json");
  const initialized = await cli(seeded, ["list"]);
  if (initialized.status !== 0) throw Error("Fixture initialization failed");
  const seedBytes = await fs.readFile(seeded), initial = JSON.parse(seedBytes), seeds = initial.prompts;
  const unchanged = structuredClone(seeds[0]), merged = structuredClone(seeds[1]), conflict = structuredClone(seeds[2]);
  merged.versions.push({ ...merged.versions[0], id: "v2", content: "MERGED exact β\n", label: "Incoming v2", changelog: "Incoming new version", isDefault: true });
  merged.versions[0].isDefault = false; merged.defaultVersionId = "v2"; merged.body = "MERGED exact β\n";
  conflict.title = "Incoming conflicting title"; conflict.updatedAt = "2000-01-01T00:00:00.000Z";
  const incoming = { ...structuredClone(unchanged), id: "preview-new", command: "/preview-new", aliases: ["/preview-alias"], title: "New preview fixture", tags: ["synthetic"], description: "Incoming authoring", variables: {}, variants: [], body: "NEW exact α\n", defaultVersionId: "v1", useCount: 0, usageCount: 0 };
  incoming.versions = [{ ...incoming.versions[0], id: "v1", promptId: incoming.id, content: incoming.body, label: "Original", changelog: "Incoming new", isDefault: true }];
  const backup = { kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", exportedAt: new Date().toISOString(), data: { prompts: [unchanged, merged, conflict, incoming], settings: initial.settings } };
  const backupFile = path.join(temporary, "good-backup.json"), malformedFile = path.join(temporary, "bad-backup.json");
  await fs.writeFile(backupFile, JSON.stringify(backup));
  await fs.writeFile(malformedFile, JSON.stringify({ kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", data: { prompts: "invalid" } }));
  for (const scenario of spec.cases) {
    currentScenario = scenario.id;
    const root = path.join(temporary, scenario.id), library = path.join(root, "nested", "library.json");
    if (["existingJson", "corruptExisting"].includes(scenario.kind)) {
      await fs.mkdir(path.dirname(library), { recursive: true });
      await fs.writeFile(library, scenario.kind === "corruptExisting" ? "{ malformed saved library\n" : seedBytes);
    }
    const before = await tree(root);
    let evidence, checks;
    if (scenario.kind === "controlledSeedless") {
      const template = await fs.readFile(path.join(here, "seedless.template.mjs"), "utf8");
      const driver = path.join(temporary, "seedless.mjs");
      await build({ stdin: { contents: template.replace('"__PD_CORE__"', JSON.stringify(path.join(source, "src/core/index.ts"))), resolveDir: source, sourcefile: "preview-seedless.mjs" }, bundle: true, platform: "node", format: "esm", target: "node20", outfile: driver, logLevel: "silent" });
      const response = await promisify(execFile)(process.execPath, [driver, library, backupFile], { maxBuffer: 1_000_000 });
      const observed = JSON.parse(response.stdout);
      evidence = { observed, before, after: await tree(root) };
      checks = { firstAndRepeatedReadOnly: !observed.before && !observed.afterFirst && !observed.afterSecond,
        seedlessCounts: matchingSummary(observed.first, spec.seedlessSummary) && matchingSummary(observed.second, spec.seedlessSummary),
        deliberateSeedlessApply: observed.applied.importedPromptCount === 4 && observed.prompts.length === 4,
        exactNewBody: observed.prompts.find(prompt => prompt.id === incoming.id)?.body === incoming.body };
    } else if (scenario.kind === "actualApply") {
      const receipt = await cli(library, ["import", backupFile, "--mode", "merge-safe"]), stored = await json(library);
      const reuse = await cli(library, ["print", "/preview-alias", "--exact"]), mergedReuse = await cli(library, ["print", merged.command, "--exact"]);
      const actualNew = stored.prompts.find(prompt => prompt.id === incoming.id), actualMerged = stored.prompts.find(prompt => prompt.id === merged.id);
      evidence = { before, after: await tree(root), receipt, stored, reuse, mergedReuse };
      checks = { deliberateSuccess: receipt.status === 0 && /1 added, 1 merged, 0 replaced, 1 skipped/.test(receipt.stderr),
        seedPolicyAndNewCount: stored.prompts.length === seeds.length + 1,
        newAuthoredExact: isDeepStrictEqual(stableAuthored(actualNew), stableAuthored(incoming)),
        unchangedSeedAuthored: isDeepStrictEqual(stableAuthored(stored.prompts.find(prompt => prompt.id === unchanged.id)), stableAuthored(unchanged)),
        conflictingSeedRetained: isDeepStrictEqual(stableAuthored(stored.prompts.find(prompt => prompt.id === conflict.id)), stableAuthored(seeds[2])),
        mergedVersionRetained: actualMerged?.versions.length === 2 && actualMerged.versions[0].content === merged.versions[0].content && actualMerged.defaultVersionId === "v2",
        exactReuseBodies: reuse.status === 0 && reuse.stdout === incoming.body && mergedReuse.status === 0 && mergedReuse.stdout === merged.body };
    } else {
      const invalid = ["corruptExisting", "malformedBackup"].includes(scenario.kind), configured = scenario.kind === "missingEnvironmentJson";
      const mode = scenario.mode ?? "merge-safe", chosenBackup = scenario.kind === "malformedBackup" ? malformedFile : backupFile;
      const textMode = scenario.kind === "missingText";
      const args = ["import", chosenBackup, "--mode", mode, "--dry-run", ...(textMode ? [] : ["--json"])];
      const receipt = await cli(library, args, configured), afterFirst = await tree(root);
      const repeat = textMode ? await cli(library, args) : null, after = await tree(root);
      const counts = invalid ? null : textMode ? textSummary(receipt.stdout) : JSON.parse(receipt.stdout);
      evidence = { before, afterFirst, after, receipt, repeat, counts, libraryExistsAfter: await exists(library) };
      checks = { filesystemExact: isDeepStrictEqual(before, afterFirst) && isDeepStrictEqual(before, after),
        correctOutcome: invalid ? receipt.status !== 0 && receipt.stderr.trim().length > 0 : receipt.status === 0,
        previewOutput: invalid ? receipt.stdout === "" : textMode ? /no changes written/i.test(receipt.stdout) : counts.mode === mode,
        ...(invalid ? {} : { validCategories: matchingSummary(counts, textMode ? Object.fromEntries(Object.entries(spec.seededSummary).filter(([key]) => key !== "versionCount")) : spec.seededSummary) }),
        ...(textMode ? { repeatedEquivalent: repeat.status === 0 && repeat.stdout === receipt.stdout && repeat.stderr === receipt.stderr } : {}) };
    }
    results.push({ id: scenario.id, checks, passed: Object.values(checks).every(Boolean), evidence });
    await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, results }, null, 2) + "\n");
  }
  const hashes = await Promise.all([bundle, path.join(source, "src/core/library.ts"), path.join(source, "src/core/fileStore.ts"), path.join(source, "src/cli/run.ts"), fileURLToPath(import.meta.url), path.join(here, "seedless.template.mjs")].map(async file => ({ path: file, sha256: hash(await fs.readFile(file)) })));
  const checks = results.flatMap(result => Object.values(result.checks));
  const report = { revision, source, evidenceType: "synthetic packaged CLI plus explicitly controlled seedless core", node: process.version,
    hashes, scenarioSha256: hash(scenarioBytes), fixtureSha256: hash(await fs.readFile(backupFile)), backup,
    passed: results.filter(result => result.passed).length, total: results.length, assertions: { passed: checks.filter(Boolean).length, total: checks.length }, results };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ passed: report.passed, total: report.total, assertions: report.assertions, results: results.map(({ id, checks, passed }) => ({ id, checks, passed })) }, null, 2));
} catch (error) {
  await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, currentScenario, results, observerError: { name: error.name, message: error.message, stack: error.stack } }, null, 2) + "\n");
  throw error;
} finally {
  for (const child of children) child.kill("SIGKILL");
  await Promise.all([...children].map(child => new Promise(resolve => child.once("close", resolve))));
  await fs.rm(temporary, { recursive: true, force: true });
}
