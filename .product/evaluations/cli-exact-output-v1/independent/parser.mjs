import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
const source = process.argv[2],
  output = process.argv[3],
  { build } = await import(
    pathToFileURL(path.resolve("node_modules/esbuild/lib/main.js"))
  ),
  compiled = await build({
    stdin: {
      contents: `export {run} from ${JSON.stringify(source + "/src/cli/run.ts")};export {PromptLibrary} from ${JSON.stringify(source + "/src/core/library.ts")};`,
      resolveDir: source,
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    packages: "external",
  }),
  temp = await fs.mkdtemp(path.join(os.tmpdir(), "pd-exact-parser-"));
await fs.writeFile(
  path.join(temp, "runner.mjs"),
  compiled.outputFiles[0].contents,
);
const { run, PromptLibrary } = await import(
    pathToFileURL(path.join(temp, "runner.mjs"))
  ),
  results = [];
try {
  for (const command of ["copy", "add", "rm", "edit"]) {
    const library = path.join(temp, command + ".json"),
      lib = new PromptLibrary({ path: library, seed: false });
    lib.addPrompt({ command: "/owned", content: "PAYLOAD" });
    const before = await fs.readFile(library);
    let copies = 0,
      reads = 0,
      creates = 0;
    const errors = [],
      out = [],
      io = {
        stdout: (...v) => out.push(v),
        stderr: (t) => errors.push(t),
        copy: () => {
          copies++;
          return { ok: true };
        },
        clipboardAvailable: () => true,
        createLibrary: () => {
          creates++;
          return new PromptLibrary({ path: library, seed: false });
        },
        readFile() {
          reads++;
          throw Error("Unexpected file read");
        },
        writeFile() {
          throw Error("Unexpected file write");
        },
        readStdin() {
          reads++;
          throw Error("Unexpected stdin read");
        },
        stdinIsTTY: () => false,
        confirm: () => true,
        editInEditor: async () => {
          throw Error("Unexpected editor");
        },
        platform: "darwin",
      };
    const args = [
        command,
        "--exact",
        "/owned",
        ...(command === "rm"
          ? ["--yes"]
          : command === "edit"
            ? ["--title", "Other"]
            : []),
      ],
      status = await run(args, io);
    results.push({
      name: "nonprint beforetoken remains non-effect " + command,
      passed:
        status === 1 &&
        copies === 0 &&
        reads === 0 &&
        creates === 0 &&
        before.equals(await fs.readFile(library)),
      observed: { status, copies, reads, creates, errors, out },
    });
    if (command === "copy") {
      const appendStatus = await run(["copy", "/owned", "--exact"], io);
      results.push({
        name: "nonprint aftertoken remains existing ignored flag (mockedcopy)",
        passed: appendStatus === 0 && copies === 1,
        observed: { appendStatus, copies, errors },
      });
    }
  }
  const sourceRevision = process.env.PROMPTDECK_EVAL_COMMIT;
  if (!/^[a-f0-9]{40}$/.test(sourceRevision || ""))
    throw new Error("Set PROMPTDECK_EVAL_COMMIT to the full source revision.");
  const sourceHashes = {};
  for (const relative of [
    "src/cli/run.ts",
    "src/cli/args.ts",
    "src/core/library.ts",
    "src/core/resolve.ts",
    "bin/promptdeck.mjs",
  ]) {
    sourceHashes[relative] = createHash("sha256")
      .update(await fs.readFile(path.join(source, relative)))
      .digest("hex");
  }
  const provenance = {
    sourceRevision,
    sourceHashes,
    node: process.version,
    driverSha256: createHash("sha256")
      .update(await fs.readFile(new URL(import.meta.url)))
      .digest("hex"),
    sourceProvenance:
      "Caller-specified tracked archive; content hashes recorded independently.",
  };
  const report = {
    ...provenance,
    evidenceType: "synthetic-CliIO-real-disposable-library-mocked-clipboard",
    passed: results.filter((x) => x.passed).length,
    total: results.length,
    results,
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      passed: report.passed,
      total: report.total,
      failures: results.filter((x) => !x.passed),
    }),
  );
} finally {
  await fs.rm(temp, { recursive: true, force: true });
}
