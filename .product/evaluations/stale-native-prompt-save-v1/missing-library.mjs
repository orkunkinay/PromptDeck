import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!sourceArg || !revision || !output) throw Error("Usage: missing-library.mjs SOURCE FULL_REVISION OUTPUT_JSON");
const source = resolve(sourceArg);
const temporary = await mkdtemp(join(tmpdir(), "pd-missing-library-"));
try {
  const outfile = join(temporary, "probe.mjs");
  await build({
    stdin: {
      resolveDir: source,
      contents: `
        import fs from "node:fs";
        import { join } from "node:path";
        import { PromptLibrary } from "./src/core/library.ts";
        const libraryPath = join(process.argv[2], "library.json");
        const library = new PromptLibrary({ path: libraryPath });
        const expected = library.addPrompt({ command: "/missing-library-draft", content: "Loaded exact old text" });
        fs.unlinkSync(libraryPath);
        const absentBeforeSave = !fs.existsSync(libraryPath);
        let error;
        try {
          library.updatePrompt(expected.command, { content: "Later local draft", minor: true }, { expectedPrompt: expected });
        } catch (caught) {
          error = caught.message;
        }
        const existsAfterSave = fs.existsSync(libraryPath);
        const rows = existsAfterSave ? JSON.parse(fs.readFileSync(libraryPath, "utf8")).prompts.map((prompt) => prompt.id) : [];
        console.log(JSON.stringify({ absentBeforeSave, error, existsAfterSave, rows }));
      `
    },
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
    logLevel: "silent"
  });
  const observed = JSON.parse(execFileSync(process.execPath, [outfile, temporary], { encoding: "utf8" }));
  const result = {
    revision,
    evidenceType: "synthetic exact tracked core guarded update",
    bundleSha256: createHash("sha256").update(await readFile(outfile)).digest("hex"),
    observed,
    pass: observed.absentBeforeSave && Boolean(observed.error) && !observed.existsAfterSave
  };
  await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result));
} finally {
  await rm(temporary, { recursive: true, force: true });
}
