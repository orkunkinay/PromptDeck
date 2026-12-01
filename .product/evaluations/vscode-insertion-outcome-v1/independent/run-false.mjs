import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(process.argv[2] ?? process.cwd());
const output = path.resolve(process.argv[3] ?? "/tmp/promptdeck-vscode-insertion-target.json");
const code = process.argv[4] ?? "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code";
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "pd-vscode-target-"));
const extension = path.join(temporary, "extension");
let report;

try {
  fs.mkdirSync(extension);
  for (const folder of ["dist", "resources"]) {
    fs.cpSync(path.join(repo, "extensions/vscode", folder), path.join(extension, folder), { recursive: true });
  }
  fs.copyFileSync(path.join(repo, "extensions/vscode/package.json"), path.join(extension, "package.json"));
  const bundlePath = path.join(extension, "dist/extension.js");
  const originalBundle = fs.readFileSync(bundlePath, "utf8");
  let clipboardCalls = 0;
  let feedbackCalls = 0;
  let bundle = originalBundle.replace(/\b(vscode\d*)\.env\.clipboard\.writeText\(/g, () => {
    clipboardCalls += 1;
    return '(async (text) => { require("node:fs").appendFileSync(process.env.PROMPTDECK_PROBE_COPIES, JSON.stringify(text) + "\\n"); })(';
  });
  bundle = bundle.replace(/\b(vscode\d*)\.window\.(showInformationMessage|showWarningMessage|showErrorMessage)\(/g, (_, api, method) => {
    feedbackCalls += 1;
    return `((...args) => { require("node:fs").appendFileSync(process.env.PROMPTDECK_PROBE_FEEDBACK, JSON.stringify({kind:"${method}",message:args[0]}) + "\\n"); return ${api}.window.${method}(...args); })(`;
  });
  if (clipboardCalls === 0 || feedbackCalls === 0) throw new Error("Native boundary instrumentation matched no calls.");
  bundle = `
async function __probeNativeEdit(editor, callback) {
  const before = {text:editor.document.getText(),version:editor.document.version,uri:editor.document.uri.toString(),selections:editor.selections.map(selection=>({start:[selection.start.line,selection.start.character],end:[selection.end.line,selection.end.character],empty:selection.isEmpty}))};
  const operations = [];
  if (process.env.PROMPTDECK_PROBE_FORCE_FALSE === "1") {require("node:fs").appendFileSync(process.env.PROMPTDECK_PROBE_EDITS, JSON.stringify({classification:"Instrumented false-return boundary, native edit intentionally not forwarded",before,result:false})+"\\n");return false;}
  const result = await editor.edit(builder => callback({
    insert(position,text) { operations.push({kind:"insert",position:[position.line,position.character],text}); builder.insert(position,text); },
    replace(range,text) { operations.push({kind:"replace",start:[range.start.line,range.start.character],end:[range.end.line,range.end.character],text}); builder.replace(range,text); }
  }));
  require("node:fs").appendFileSync(process.env.PROMPTDECK_PROBE_EDITS, JSON.stringify({before,result,operations,after:{text:editor.document.getText(),version:editor.document.version}})+"\\n");
  return result;
}
` + bundle.replace(/await editor\.edit\(/g, "await __probeNativeEdit(editor, ");
  fs.writeFileSync(bundlePath, bundle);

  fs.mkdirSync(path.join(temporary, "data/User"), { recursive: true });
  fs.writeFileSync(path.join(temporary, "data/User/settings.json"), JSON.stringify({
    "workbench.startupEditor": "none",
    "update.mode": "none",
    "telemetry.telemetryLevel": "off",
    "extensions.ignoreRecommendations": true,
    "workbench.editor.enablePreview": false,
  }));
  const resultPath = path.join(temporary, "result.json");
  const run = spawnSync(code, [
    "--user-data-dir", path.join(temporary, "data"),
    "--extensions-dir", path.join(temporary, "extensions"),
    "--extensionDevelopmentPath=" + extension,
    "--extensionTestsPath=" + path.join(here, "probe-false.cjs"),
    "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window", "--wait",
  ], {
    env: {
      ...process.env,
      PROMPTDECK_LIBRARY: path.join(temporary, "library.json"),
      PROMPTDECK_PROBE_RESULT: resultPath,
      PROMPTDECK_PROBE_COPIES: path.join(temporary, "copies.jsonl"),
      PROMPTDECK_PROBE_FEEDBACK: path.join(temporary, "feedback.jsonl"),
      PROMPTDECK_PROBE_EDITS: path.join(temporary, "edits.jsonl"),
    },
    stdio: "inherit",
    timeout: 60000,
  });
  report = fs.existsSync(resultPath)
    ? JSON.parse(fs.readFileSync(resultPath, "utf8"))
    : { completed: false, error: run.error?.message ?? "Extension host produced no result." };
  report.sourceRevision = process.env.PROMPTDECK_EVAL_COMMIT ?? execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
  report.sourceSha256 = createHash("sha256").update(fs.readFileSync(path.join(repo, "extensions/vscode/src/extension.ts"))).digest("hex");
  report.originalBundleSha256 = createHash("sha256").update(originalBundle).digest("hex");
  report.scenariosSha256 = createHash("sha256").update(fs.readFileSync(path.join(here, "scenarios.json"))).digest("hex");
  report.independentProbeSha256 = createHash("sha256").update(fs.readFileSync(path.join(here, "probe-false.cjs"))).digest("hex");
  report.fixtureProvenance = "Independent holdouts in probe; inherited scenariosSha256 refers only to copied developer manifest";
  report.instrumentation = {
    temporaryGeneratedBundleOnly: true,
    nativeClipboardCallsReplaced: clipboardCalls,
    feedbackCallsObserved: feedbackCalls,
    nativeClipboard: "Replaced with a file recorder.",
    feedback: "Recorded and forwarded to VS Code.",
    input: "Native Quick Pick and input box accepted through VS Code commands.",
  };
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ output, completed: report.completed, passed: report.passed, total: report.total, error: report.error }, null, 2));
process.exitCode = report.completed ? 0 : 1;
