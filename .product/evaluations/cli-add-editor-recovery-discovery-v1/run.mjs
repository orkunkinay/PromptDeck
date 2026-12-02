import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE FULL_REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), bundle = path.join(source, "bin/promptdeck.mjs"), here = path.dirname(fileURLToPath(import.meta.url));
const editor = path.join(here, "editor.cjs"), temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-add-editor-discovery-"));
const results = [], children = new Set();
const exists = file => fs.access(file).then(() => true, () => false);
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const pause = ms => new Promise(done => setTimeout(done, ms));
try {
  for (const id of ["normal-success", "concurrent-command-owner", "existing-command-owner"]) {
    const folder = path.join(temporary, id), editorTemporary = path.join(folder, "owned-editor-tmp");
    await fs.mkdir(editorTemporary, { recursive: true });
    const library = path.join(folder, "library.json");
    const env = { ...process.env, PROMPTDECK_LIBRARY: library, EDITOR: quote(process.execPath) + " " + quote(editor), VISUAL: "", TMPDIR: editorTemporary, PD_ADD_DISCOVERY_CONTROL: folder };
    const cli = args => {
      const result = spawnSync(process.execPath, [bundle, ...args, "--library", library], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15000 });
      if (result.error) throw result.error;
      return { args, status: result.status, signal: result.signal, stdout: result.stdout, stderr: result.stderr };
    };
    const initialized = cli(["list"]);
    let originalOwner;
    if (id === "existing-command-owner") originalOwner = cli(["add", "/add-shared", "--title", "Existing owner", "--content", "Existing committed body\n"]);
    const beforeBytes = await fs.readFile(library);
    let stdout = "", stderr = "";
    const child = spawn(process.execPath, [bundle, "add", "/add-shared", "--edit", "--library", library], { env, stdio: ["ignore", "pipe", "pipe"] });
    children.add(child);
    child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
    let completed = false;
    const completion = new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("close", (status, signal) => { children.delete(child); completed = true; resolve({ status, signal, stdout, stderr }); });
    });
    const readyPath = path.join(folder, "ready.json"), deadline = Date.now() + 10000;
    while (!(await exists(readyPath))) {
      if (completed || Date.now() > deadline) throw Error("Controlled editor did not produce changed draft");
      await pause(10);
    }
    const ready = JSON.parse(await fs.readFile(readyPath, "utf8"));
    let competing;
    if (id === "concurrent-command-owner") competing = cli(["add", "/add-shared", "--title", "Remote owner", "--content", "Remote committed body\n"]);
    const beforeReleaseBytes = await fs.readFile(library), beforeRelease = JSON.parse(beforeReleaseBytes);
    await fs.writeFile(path.join(folder, "release"), "release once\n");
    const receipt = await completion;
    const afterBytes = await fs.readFile(library), after = JSON.parse(afterBytes);
    const target = after.prompts.find(prompt => prompt.command === "/add-shared");
    const draftExists = await exists(ready.filename), draftDirectoryExists = await exists(path.dirname(ready.filename));
    results.push({ id, initialized, originalOwner, competing, ready, receipt,
      beforeBytesSha256: sha(beforeBytes), beforeReleaseBytesSha256: sha(beforeReleaseBytes), afterBytesSha256: sha(afterBytes),
      beforeReleaseOwner: beforeRelease.prompts.find(prompt => prompt.command === "/add-shared"), afterOwner: target,
      libraryExactAfterFailure: id === "normal-success" ? null : beforeReleaseBytes.equals(afterBytes),
      currentReuse: cli(["print", "/add-shared", "--exact"]),
      draftExistsAfterExit: draftExists, draftDirectoryExistsAfterExit: draftDirectoryExists,
      ownedTemporaryEntries: await fs.readdir(editorTemporary),
      retainedDraftText: draftExists ? await fs.readFile(ready.filename, "utf8") : null,
      recoveryPathDisclosed: receipt.stderr.includes(ready.filename) && /kept|recover/i.test(receipt.stderr),
      initialTemplateChanged: ready.initial !== ready.edited,
      savedLocalDraftExactly: id === "normal-success" ? target?.body === "Local authored Add body α\r\nno final newline" && target.versions.length === 1 && target.versions[0].content === target.body && target.title === "Local authored Add" : null });
    await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, results }, null, 2) + "\n");
  }
  const hashes = await Promise.all([bundle, path.join(source, "src/cli/run.ts"), fileURLToPath(import.meta.url), editor].map(async file => ({ path: file, sha256: sha(await fs.readFile(file)) })));
  const report = { revision, source, evidenceType: "synthetic actual packaged CLI with explicit non-GUI script editor and owned TMPDIR", node: process.version, hashes, results };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(results.map(({ id, receipt, draftExistsAfterExit, draftDirectoryExistsAfterExit, libraryExactAfterFailure, initialTemplateChanged, savedLocalDraftExactly, recoveryPathDisclosed }) => ({ id, receipt, draftExistsAfterExit, draftDirectoryExistsAfterExit, libraryExactAfterFailure, initialTemplateChanged, savedLocalDraftExactly, recoveryPathDisclosed })), null, 2));
} finally {
  for (const child of children) child.kill("SIGKILL");
  await Promise.all([...children].map(child => new Promise(resolve => child.once("close", resolve))));
  await fs.rm(temporary, { recursive: true, force: true });
}
