const fs = require("node:fs");
const path = require("node:path");
const folder = process.env.PD_ADD_DISCOVERY_CONTROL;
const filename = process.argv.at(-1);
const initial = fs.readFileSync(filename, "utf8");
const closing = initial.indexOf("\n---\n");
if (closing < 0) throw Error("No editable frontmatter delimiter");
const header = initial.slice(0, closing)
  .replace(/^title:.*$/m, "title: Local authored Add")
  .replace(/^aliases:.*$/m, "aliases: [/draft-short]")
  .replace(/^tags:.*$/m, "tags: [authored, recovery]")
  .replace(/^description:.*$/m, "description: Authored Add draft");
const edited = header + "\n---\nLocal authored Add body α\r\nno final newline";
fs.writeFileSync(filename, edited);
fs.writeFileSync(path.join(folder, "ready.json"), JSON.stringify({
  filename, editorPid: process.pid, initial, edited,
  existsBeforeExit: fs.existsSync(filename), mode: fs.statSync(filename).mode & 0o777
}));
const deadline = Date.now() + 15000;
while (!fs.existsSync(path.join(folder, "release"))) {
  if (Date.now() > deadline) throw Error("Controlled Add editor release timeout");
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
}
