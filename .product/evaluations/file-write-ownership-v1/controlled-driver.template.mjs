import { PromptLibrary } from "__PD_CORE__";
import { run, createDefaultIO } from "__PD_CLI__";
import fs from "node:fs";

const [task, libraryPath, recorder] = process.argv.slice(2);
const library = new PromptLibrary({ path: libraryPath, seed: task !== "seedless" });
try {
  if (task === "settings") {
    const result = library.updateSettings({ trigger: "!!" });
    console.log(JSON.stringify({ task, completed: true, result }));
  } else if (task === "seedless") {
    console.log(JSON.stringify({ task, completed: true, rows: library.list() }));
  } else if (task === "copy") {
    const copies = [];
    const stdout = [], stderr = [];
    const status = await run(["copy", "/fixed-base", "--library", libraryPath], createDefaultIO({
      clipboardAvailable: () => true,
      copy: text => { copies.push(text); fs.writeFileSync(recorder, JSON.stringify(copies)); return { ok: true }; },
      stdout: text => stdout.push(text),
      stderr: text => stderr.push(text)
    }));
    console.log(JSON.stringify({ task, completed: true, status, copies, stdout, stderr }));
    process.exitCode = status;
  } else throw Error("Unknown controlled task");
} catch (error) {
  console.log(JSON.stringify({ task, completed: false, error: error.message, code: error.code }));
  process.exitCode = 1;
}
