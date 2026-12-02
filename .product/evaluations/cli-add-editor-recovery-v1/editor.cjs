const fs = require("node:fs");
const path = require("node:path");
const folder = process.env.PD_ADD_FIXED_CONTROL;
const filename = process.argv.at(-1);
const mode = process.env.PD_ADD_FIXED_MODE || "save";
const initial = fs.readFileSync(filename, "utf8");
fs.appendFileSync(path.join(folder, "openings.jsonl"), JSON.stringify({ filename, mode, pid: process.pid }) + "\n");
const closing = initial.indexOf("\n---\n");
if (closing < 0) throw Error("No frontmatter delimiter in synthetic Add document");
const title = "Authored Add recovery";
const body = "PRIVATE-ADD-CONTENT α\r\nExact final line without newline";
const edited = mode === "unchanged" ? initial : initial.slice(0, closing)
  .replace(/^title:.*$/m, "title: " + title)
  .replace(/^aliases:.*$/m, "aliases: [/fixed-add-alias]")
  .replace(/^tags:.*$/m, "tags: [private-authored-tag]")
  .replace(/^description:.*$/m, "description: Private authored description") + "\n---\n" + body;
if (mode !== "unchanged") fs.writeFileSync(filename, edited);
fs.writeFileSync(path.join(folder, "ready.json"), JSON.stringify({ filename, mode, initial, edited, title, body,
  existsBeforeExit: fs.existsSync(filename), initialMode: fs.statSync(filename).mode & 0o777 }));
const deadline = Date.now() + 15000;
while (!fs.existsSync(path.join(folder, "release"))) {
  if (Date.now() > deadline) throw Error("Synthetic Add editor release timeout");
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
}
if (mode === "cancel") process.exitCode = 1;
