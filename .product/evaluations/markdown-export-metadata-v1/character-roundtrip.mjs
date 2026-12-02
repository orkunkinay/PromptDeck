import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";

const [source, revision, output] = process.argv.slice(2);
if (!output) throw Error("SOURCE REVISION OUTPUT are required");
const require = createRequire(import.meta.url);
const yaml = require("yaml");
const path = resolve(source, "src/shared/importExport/markdown.ts");
const sha256 = createHash("sha256").update(readFileSync(path)).digest("hex");
const { outputFiles: [entry] } = await build({ entryPoints: [path], platform: "node", format: "esm", bundle: true, write: false });
const { promptToMarkdown } = await import(`data:text/javascript;base64,${Buffer.from(entry.contents).toString("base64")}`);
const ruby = `begin
  puts JSON.generate(Psych.safe_load(STDIN.read))
rescue StandardError => error
  warn error.class.to_s
  exit 1
end`;
const version = spawnSync("ruby", ["-rpsych", "-e", "puts Psych::VERSION"], { encoding: "utf8" });
if (version.status !== 0) throw Error("The comparator requires the installed Ruby Psych parser");

const body = "Synthetic Markdown body.\n";
const cases = [0x00, 0x1f, 0x7f, 0x80, 0x85, 0x9f, 0x2028, 0x2029, 0xfeff, 0xfffe, 0xffff, 0x03a9];
const results = cases.map((code) => {
  const tag = `owned${String.fromCodePoint(code)}value`;
  const text = promptToMarkdown({
    id: "owned", title: "Owned", command: "/owned", aliases: [], tags: [tag],
    defaultVersionId: "v1", versions: [{ id: "v1", content: body }]
  });
  const boundary = text.indexOf("\n---\n", 4);
  const header = text.slice(4, boundary);
  const node = yaml.parseDocument(header);
  const parsed = spawnSync("ruby", ["-rpsych", "-rjson", "-e", ruby], { input: header, encoding: "utf8" });
  const checks = {
    nodeStringExact: node.errors.length === 0 && node.toJSON()?.tags?.[0] === tag,
    psychStringExact: parsed.status === 0 && JSON.parse(parsed.stdout)?.tags?.[0] === tag,
    titleAndBodyExact: text.slice(boundary + 5) === `\n# Owned\n\n${body}`
  };
  return {
    character: `U+${code.toString(16).toUpperCase().padStart(4, "0")}`,
    checks, passed: Object.values(checks).every(Boolean),
    rubyError: parsed.status === 0 ? null : parsed.stderr.trim()
  };
});
const report = { evidenceType: "synthetic formatter output and two independent local YAML parsers", revision, sha256,
  rubyPsych: version.stdout.trim(), results, passed: results.filter(result => result.passed).length, total: results.length };
writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ passed: report.passed, total: report.total, failures: results.filter(result => !result.passed).map(result => result.character) }));
