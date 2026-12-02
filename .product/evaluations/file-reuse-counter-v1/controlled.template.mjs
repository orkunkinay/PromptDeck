import fs from "node:fs";
import { PromptLibrary, createLibraryFile } from "__PD_CORE__";
import { run, createDefaultIO } from "__PD_CLI__";

const [libraryPath, fixturePath] = process.argv.slice(2);
const { fixtures, scenarios } = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
const library = new PromptLibrary({ path: libraryPath, seed: false });
const queryResults = () => Object.fromEntries(scenarios.queries.map(query => [query, library.search(query).map(({ prompt, score, reason }) => ({ id: prompt.id, score, reason }))]));
const results = [];
for (const fixture of fixtures) {
  fs.writeFileSync(libraryPath, JSON.stringify(createLibraryFile(fixture.prompts, fixture.settings)) + "\n");
  const beforeBytes = fs.readFileSync(libraryPath);
  const before = library.list();
  const searches = queryResults();
  const resolution = library.resolve("/alias-target");
  const printed = [], printErrors = [];
  const printStatus = await run(["print", "/usage-target", "--exact", "--library", libraryPath], createDefaultIO({
    stdout: text => printed.push(text), stderr: text => printErrors.push(text)
  }));
  const observational = { searches, resolvedId: resolution?.prompt.id, printStatus, printed, printErrors,
    bytesUnchanged: beforeBytes.equals(fs.readFileSync(libraryPath)) };
  const steps = [];
  for (let index = 0; index < scenarios.reusesPerCase; index++) {
    const copies = [], stderr = [], stdout = [];
    const recorder = libraryPath + ".copy-recorder.json";
    fs.writeFileSync(recorder, JSON.stringify(copies));
    const startedAt = new Date().toISOString();
    const status = await run(["copy", "/usage-target", "--library", libraryPath], createDefaultIO({
      clipboardAvailable: () => true,
      copy: text => { copies.push(text); fs.writeFileSync(recorder, JSON.stringify(copies)); return { ok: true }; },
      stdout: text => stdout.push(text), stderr: text => stderr.push(text)
    }));
    const finishedAt = new Date().toISOString();
    steps.push({ step: index + 1, startedAt, finishedAt, status,
      copies: JSON.parse(fs.readFileSync(recorder, "utf8")), stdout, stderr,
      prompts: library.list(), settings: library.store.load().settings, searches: queryResults() });
  }
  results.push({ id: fixture.id, before, observational, steps });
}
console.log(JSON.stringify(results));
