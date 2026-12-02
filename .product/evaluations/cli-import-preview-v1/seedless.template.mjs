import fs from "node:fs";
import { PromptLibrary } from "__PD_CORE__";
const [libraryPath, backupPath] = process.argv.slice(2);
const library = new PromptLibrary({ path: libraryPath, seed: false });
const raw = JSON.parse(fs.readFileSync(backupPath, "utf8"));
const before = fs.existsSync(libraryPath);
const first = library.planImport(raw), afterFirst = fs.existsSync(libraryPath);
const second = library.planImport(raw), afterSecond = fs.existsSync(libraryPath);
const applied = library.importBackup(raw, "merge-safe");
console.log(JSON.stringify({ before, afterFirst, afterSecond, first: first.plan.summary, second: second.plan.summary,
  applied: { importedPromptCount: applied.importedPromptCount, mergedPromptCount: applied.mergedPromptCount, skippedConflictCount: applied.skippedConflictCount },
  prompts: library.list() }));
