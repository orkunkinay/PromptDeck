import fs from "node:fs";
import { PromptLibrary, createLibraryFile } from "__PD_CORE__";
import { run, createDefaultIO } from "__PD_CLI__";

const [libraryPath, fixturesPath] = process.argv.slice(2);
const fixtures = JSON.parse(fs.readFileSync(fixturesPath, "utf8"));
const library = new PromptLibrary({ path: libraryPath, seed: false });
const results = [];
for (const fixture of fixtures) {
  fs.writeFileSync(libraryPath, JSON.stringify(createLibraryFile(fixture.prompts)) + "\n");
  const before = library.list();
  const copies = [], stderr = [], stdout = [];
  const recorder = libraryPath + ".copy-recorder.json";
  fs.writeFileSync(recorder, JSON.stringify(copies));
  const status = await run(["copy", fixture.targetCommand, "--library", libraryPath], createDefaultIO({
    clipboardAvailable: () => true,
    copy: value => { copies.push(value); fs.writeFileSync(recorder, JSON.stringify(copies)); return { ok: true }; },
    stdout: value => stdout.push(value),
    stderr: value => stderr.push(value)
  }));
  const after = library.list();
  const ranking = library.search("shared").map(({ prompt, score, reason }) => ({ id: prompt.id, score, reason }));
  results.push({ id: fixture.id, before, after, status, copies: JSON.parse(fs.readFileSync(recorder, "utf8")), stdout, stderr, ranking });
}
console.log(JSON.stringify(results));
