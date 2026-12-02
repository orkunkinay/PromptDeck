import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), bundle = path.join(source, "bin/promptdeck.mjs");
const temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-dryrun-discovery-"));
const children = new Set();
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const exists = file => fs.access(file).then(() => true, () => false);
const json = file => fs.readFile(file, "utf8").then(JSON.parse);
async function tree(directory, prefix = "") {
  if (!(await exists(directory))) return [];
  const entries = await fs.readdir(directory, { withFileTypes: true }), result = [];
  for (const entry of entries) {
    const relative = path.join(prefix, entry.name), file = path.join(directory, entry.name);
    result.push({ path: relative, directory: entry.isDirectory(), ...(entry.isFile() ? { bytes: (await fs.stat(file)).size, sha256: hash(await fs.readFile(file)) } : {}) });
    if (entry.isDirectory()) result.push(...await tree(file, relative));
  }
  return result;
}
function cli(library, args) {
  const child = spawn(process.execPath, [bundle, ...args, "--library", library], {
    env: { ...process.env, PROMPTDECK_LIBRARY: library }, cwd: temporary, stdio: ["ignore", "pipe", "pipe"]
  });
  children.add(child);
  const stdout = [], stderr = [];
  child.stdout.on("data", data => stdout.push(data)); child.stderr.on("data", data => stderr.push(data));
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status, signal) => { children.delete(child); resolve({ args, status, signal, stdout: Buffer.concat(stdout).toString("utf8"), stderr: Buffer.concat(stderr).toString("utf8") }); });
  });
}
try {
  const sourceLibrary = path.join(temporary, "source-library.json"), backupPath = path.join(temporary, "good-backup.json");
  const fixtureAdd = await cli(sourceLibrary, ["add", "/dry-plan-fixture", "--content", "REUSED exact α\n"]);
  const fixtureExport = await cli(sourceLibrary, ["export", backupPath]);
  if (fixtureAdd.status !== 0 || fixtureExport.status !== 0) throw Error("Ordinary fixture setup failed");
  const sourceBytes = await fs.readFile(sourceLibrary), backup = await json(backupPath);

  const missingParent = path.join(temporary, "first-use", "nested"), missingLibrary = path.join(missingParent, "library.json");
  const beforeMissing = { parentExists: await exists(missingParent), libraryExists: await exists(missingLibrary), tree: await tree(path.join(temporary, "first-use")) };
  const missingPreview = await cli(missingLibrary, ["import", backupPath, "--mode", "merge-safe", "--dry-run"]);
  const firstStored = await exists(missingLibrary) ? await json(missingLibrary) : null;
  const afterMissing = { parentExists: await exists(missingParent), libraryExists: await exists(missingLibrary), tree: await tree(path.join(temporary, "first-use")),
    stored: firstStored, importedFixturePresent: firstStored?.prompts.some(prompt => prompt.command === "/dry-plan-fixture") ?? false };

  const existingParent = path.join(temporary, "existing"); await fs.mkdir(existingParent);
  const existingLibrary = path.join(existingParent, "library.json"); await fs.writeFile(existingLibrary, sourceBytes);
  const beforeExisting = { bytesSha256: hash(await fs.readFile(existingLibrary)), tree: await tree(existingParent) };
  const existingPreview = await cli(existingLibrary, ["import", backupPath, "--mode", "merge-safe", "--dry-run", "--json"]);
  const afterExisting = { bytesSha256: hash(await fs.readFile(existingLibrary)), tree: await tree(existingParent) };

  const actualParent = path.join(temporary, "actual", "nested"), actualLibrary = path.join(actualParent, "library.json");
  const beforeActual = { parentExists: await exists(actualParent), libraryExists: await exists(actualLibrary) };
  const actualImport = await cli(actualLibrary, ["import", backupPath, "--mode", "merge-safe"]);
  const actualStored = await json(actualLibrary);
  const actualReuse = await cli(actualLibrary, ["print", "/dry-plan-fixture", "--exact"]);
  const plainCounts = Object.fromEntries([...missingPreview.stdout.matchAll(/^\s*(prompts in backup|new|merged \(added versions\)|unchanged|conflicts|conflicts newer locally):\s*(\d+)/gm)].map(match => [match[1], Number(match[2])]));
  const existingCounts = JSON.parse(existingPreview.stdout);
  const checks = {
    fixtureValid: backup.kind === "promptdeck.backup" && backup.data.prompts.length === 6,
    missingPreviewSuccess: missingPreview.status === 0,
    missingPreviewClaimsNoChanges: /no changes written/i.test(missingPreview.stdout),
    missingPreviewCreatedFile: !beforeMissing.libraryExists && afterMissing.libraryExists,
    missingPreviewCreatedOnlySeeds: afterMissing.stored?.prompts.length === 5 && !afterMissing.importedFixturePresent,
    missingPreviewCounts: plainCounts.new === 1 && plainCounts.unchanged === 5,
    existingPreviewSuccess: existingPreview.status === 0,
    existingBytesUnchanged: beforeExisting.bytesSha256 === afterExisting.bytesSha256,
    existingTreeUnchanged: JSON.stringify(beforeExisting.tree) === JSON.stringify(afterExisting.tree),
    existingCountsValid: existingCounts.newPromptCount === 0 && existingCounts.unchangedPromptCount === 6,
    deliberateImportSuccess: actualImport.status === 0 && /1 added/i.test(actualImport.stderr),
    deliberateImportRetainsSeedsAndFixture: actualStored.prompts.length === 6,
    deliberateReuseExact: actualReuse.status === 0 && actualReuse.stdout === "REUSED exact α\n"
  };
  const hashes = await Promise.all([bundle, path.join(source, "src/core/library.ts"), path.join(source, "src/core/fileStore.ts"), path.join(source, "src/cli/run.ts"), fileURLToPath(import.meta.url)].map(async file => ({ path: file, sha256: hash(await fs.readFile(file)) })));
  const report = { revision, source, evidenceType: "synthetic actual packaged CLI with real disposable files", node: process.version, hashes,
    fixtureAdd, fixtureExport, backupPromptCount: backup.data.prompts.length,
    missing: { before: beforeMissing, receipt: missingPreview, after: afterMissing, counts: plainCounts },
    existing: { before: beforeExisting, receipt: existingPreview, after: afterExisting, counts: existingCounts },
    actual: { before: beforeActual, receipt: actualImport, stored: actualStored, reuse: actualReuse, tree: await tree(path.join(temporary, "actual")) }, checks };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ checks, missingReceipt: missingPreview, existingCounts, actualReceipt: actualImport }, null, 2));
} finally {
  for (const child of children) child.kill("SIGKILL");
  await Promise.all([...children].map(child => new Promise(resolve => child.once("close", resolve))));
  await fs.rm(temporary, { recursive: true, force: true });
}
