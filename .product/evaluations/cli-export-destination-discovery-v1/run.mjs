import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), bundle = path.join(source, "bin/promptdeck.mjs");
const temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-export-destination-"));
const children = new Set();
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const capture = Buffer.from("Capture α\r\nsecond line, no final newline", "utf8");
const edited = Buffer.from("Reusable β\nline two\n", "utf8");
function cli(library, args, input) {
  const child = spawn(process.execPath, [bundle, ...args, "--library", library], {
    env: { ...process.env, PROMPTDECK_LIBRARY: library }, cwd: temporary,
    stdio: ["pipe", "pipe", "pipe"]
  });
  children.add(child);
  const stdout = [], stderr = [];
  child.stdout.on("data", chunk => stdout.push(chunk));
  child.stderr.on("data", chunk => stderr.push(chunk));
  child.stdin.on("error", () => {});
  child.stdin.end(input);
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status, signal) => {
      children.delete(child);
      resolve({ args, status, signal, stdout: Buffer.concat(stdout).toString("utf8"),
        stdoutHex: Buffer.concat(stdout).toString("hex"), stderr: Buffer.concat(stderr).toString("utf8") });
    });
  });
}
try {
  const library = path.join(temporary, "library.json"), backup = path.join(temporary, "safe-backup.json"), restored = path.join(temporary, "restored.json");
  const add = await cli(library, ["add", "/portable-capture", "--title", "Portability capture", "--alias", "portable-short", "--tags", "capture,reuse", "--desc", "Synthetic portability journey"], capture);
  const firstPrint = await cli(library, ["print", "/portable-short", "--exact"]);
  const edit = await cli(library, ["edit", "/portable-capture", "--content", edited.toString("utf8")]);
  const beforeExportBytes = await fs.readFile(library), beforeExport = JSON.parse(beforeExportBytes);
  const exportSafe = await cli(library, ["export", backup]);
  const afterExportBytes = await fs.readFile(library), safeBackupBytes = await fs.readFile(backup), safeBackup = JSON.parse(safeBackupBytes);
  const importFresh = await cli(restored, ["import", backup, "--mode", "replace"]);
  const restoredFile = JSON.parse(await fs.readFile(restored));
  const restoredPrint = await cli(restored, ["print", "/portable-short", "--exact"]);
  const prompt = beforeExport.prompts.find(row => row.command === "/portable-capture");
  const normal = { add, firstPrint, edit, exportSafe, importFresh, restoredPrint, prompt, restoredFile,
    checks: {
      allCommandsSuccessful: [add, firstPrint, edit, exportSafe, importFresh, restoredPrint].every(result => result.status === 0),
      captureExact: firstPrint.stdoutHex === capture.toString("hex"),
      twoVersionHistory: prompt.versions.length === 2 && prompt.versions[0].content === capture.toString("utf8") && prompt.versions[1].content === edited.toString("utf8"),
      exportReadOnly: beforeExportBytes.equals(afterExportBytes),
      exactBackupRecords: isDeepStrictEqual(safeBackup.data.prompts, beforeExport.prompts),
      exactImportedRecords: isDeepStrictEqual(restoredFile.prompts, beforeExport.prompts),
      exactImportedSettings: isDeepStrictEqual(restoredFile.settings, beforeExport.settings),
      reuseExact: restoredPrint.stdoutHex === edited.toString("hex")
    } };

  const selfTarget = path.join(temporary, "self-target.json");
  await fs.writeFile(selfTarget, beforeExportBytes);
  const exportSelf = await cli(selfTarget, ["export", selfTarget]);
  const afterSelfBytes = await fs.readFile(selfTarget), afterSelf = JSON.parse(afterSelfBytes);
  const reuseAfterSelf = await cli(selfTarget, ["print", "/portable-short", "--exact"]);
  const listAfterSelf = await cli(selfTarget, ["list"]);
  const afterFailedReads = await fs.readFile(selfTarget);
  const selfExport = { exportSelf, reuseAfterSelf, listAfterSelf,
    beforeKind: beforeExport.kind, afterKind: afterSelf.kind,
    beforeBytesSha256: hash(beforeExportBytes), afterBytesSha256: hash(afterSelfBytes),
    libraryReplaced: !beforeExportBytes.equals(afterSelfBytes),
    backupStillContainsExactPrompts: isDeepStrictEqual(afterSelf.data?.prompts, beforeExport.prompts),
    failedReadsPreserveBackupBytes: afterSelfBytes.equals(afterFailedReads) };

  const importRecovery = await cli(selfTarget, ["import", backup, "--mode", "replace"]);
  const recoveryBytes = await fs.readFile(selfTarget);
  const recovery = { importRecovery, targetBytesUnchanged: afterSelfBytes.equals(recoveryBytes), targetKind: JSON.parse(recoveryBytes).kind };
  const hashes = await Promise.all([bundle, path.join(source, "src/cli/run.ts"), path.join(source, "src/core/fileStore.ts"), fileURLToPath(import.meta.url)].map(async file => ({ path: file, sha256: hash(await fs.readFile(file)) })));
  const report = { revision, source, evidenceType: "synthetic actual packaged CLI capture, backup, import and self-target export", node: process.version, hashes,
    captureHex: capture.toString("hex"), editedHex: edited.toString("hex"), normal, selfExport, recovery,
    safeBackup: { kind: safeBackup.kind, bytesSha256: hash(safeBackupBytes), prompts: safeBackup.data.prompts },
    notes: ["Two positive ordinary journeys and one self-target/recovery probe use only explicitly selected temporary files.", "The overwritten active library still contains its prompts within a valid backup envelope; normal library commands cannot read that envelope as their library."] };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ positiveChecks: normal.checks, selfExport, recovery }, null, 2));
} finally {
  for (const child of children) child.kill("SIGKILL");
  await Promise.all([...children].map(child => new Promise(resolve => child.once("close", resolve))));
  await fs.rm(temporary, { recursive: true, force: true });
}
