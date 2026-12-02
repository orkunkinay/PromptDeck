import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const original = new URL("../confirmed-palette-trigger-v1/equivalent-trigger.mjs", import.meta.url);
const source = await readFile(original, "utf8");
const sha256 = createHash("sha256").update(source).digest("hex");
const originalSha256 = "3025eef5b9f50e99f451bbd5839dad4ec9ed74852b3e2532713c54f068e820df";
if (sha256 !== originalSha256) throw new Error("The frozen equivalence observer changed");

const iteration = "for (const scenario of scenarios) {";
if (source.split(iteration).length !== 2) throw new Error("Cannot select the independently retained ready scenarios");
const readyIteration = "for (const scenario of scenarios.filter(entry => entry.next !== undefined)) {";
const scratch = await mkdtemp(join(tmpdir(), "pd-ready-trigger-equivalence-"));
try {
  const runner = join(scratch, "equivalent-trigger.mjs");
  await writeFile(runner, source.replace(iteration, readyIteration));
  await symlink(fileURLToPath(new URL("../../../node_modules", import.meta.url)), join(scratch, "node_modules"), "dir");
  const child = spawnSync(process.execPath, [runner, ...process.argv.slice(2)], { stdio: "inherit" });
  if (child.error) throw child.error;
  process.exitCode = child.status ?? 1;
} finally {
  await rm(scratch, { recursive: true, force: true });
}
