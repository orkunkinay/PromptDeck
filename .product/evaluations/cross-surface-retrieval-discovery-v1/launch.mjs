import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { prompts } from "./fixture.mjs";
const port = await new Promise((resolve) => {
  const server = net.createServer();
  server.listen(0, "127.0.0.1", () => {
    const p = server.address().port;
    server.close(() => resolve(p));
  });
});
fs.writeFileSync("/tmp/pd-alias-debug-port", String(port));
const [source, revision, output = "/tmp/pd-alias-vscode-result.json"] = process.argv.slice(2);
if (!source || !revision) throw Error("Usage: node launch.mjs SOURCE REVISION [OUTPUT]");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "pd-alias-vscode-"));
let report;
try {
  const extension = path.join(temporary, "extension");
  fs.mkdirSync(extension);
  fs.cpSync(path.join(source, "extensions/vscode/dist"), path.join(extension, "dist"), { recursive: true });
  fs.copyFileSync(path.join(source, "extensions/vscode/package.json"), path.join(extension, "package.json"));
  const bundlePath = path.join(extension, "dist/extension.js");
  const original = fs.readFileSync(bundlePath, "utf8");
  let blockedCalls = 0;
  const patched = original.replace(/\b(vscode\d*)\.env\.clipboard\.writeText\(/g, () => {
    blockedCalls++;
    return '(()=>{throw Error("Unexpected clipboard path in isolated alias discovery")})(';
  });
  if (!blockedCalls) throw Error("No clipboard boundaries matched");
  fs.writeFileSync(bundlePath, patched);
  fs.mkdirSync(path.join(temporary, "data/User"), { recursive: true });
  fs.writeFileSync(path.join(temporary, "data/User/settings.json"), JSON.stringify({ "workbench.startupEditor": "none", "update.mode": "none", "telemetry.telemetryLevel": "off", "extensions.ignoreRecommendations": true, "workbench.editor.enablePreview": false }));
  const library = path.join(temporary, "library.json");
  fs.writeFileSync(library, JSON.stringify({ kind: "promptdeck.library", schemaVersion: 1, prompts }));
  const output2 = path.join(temporary, "result.json");
  const run = spawnSync("/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code", ["--user-data-dir", path.join(temporary, "data"), "--extensions-dir", path.join(temporary, "extensions"), "--extensionDevelopmentPath=" + extension, "--extensionTestsPath=" + new URL("./probe.cjs", import.meta.url).pathname, "--remote-debugging-port=" + port, "--remote-debugging-address=127.0.0.1", "--skip-welcome", "--skip-release-notes", "--disable-updates", "--new-window", "--wait"], { env: { ...process.env, PROMPTDECK_LIBRARY: library, PROMPTDECK_PROBE_RESULT: output2 }, stdio: "inherit", timeout: 18e4 });
  report = fs.existsSync(output2) ? JSON.parse(fs.readFileSync(output2)) : {};
  Object.assign(report, { source, revision, launcherStatus: run.status, launcherError: run.error?.message, clipboardBoundaryCallsBlocked: blockedCalls, sourceSha256: createHash("sha256").update(fs.readFileSync(path.join(source, "extensions/vscode/src/extension.ts"))).digest("hex"), adapterSha256: createHash("sha256").update(fs.readFileSync(path.join(source, "extensions/vscode/src/adapter.ts"))).digest("hex"), originalBundleSha256: createHash("sha256").update(original).digest("hex") });
} finally {
  fs.rmSync(temporary, { recursive: true, force: true });
}
fs.writeFileSync(output, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
