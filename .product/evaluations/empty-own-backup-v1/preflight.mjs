import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual as equal } from "node:util";
import { verifyRelease, sha } from "../popup-library-readiness-discovery-v1/preflight.mjs";
export function freezePath(kind) {
  return kind === "One calibrated O105 headless own-backup discovery" ? "./freeze-v2.json" : "./freeze.json";
}
async function released(file, protocol) {
  const supplied = JSON.parse(await fs.readFile(file));
  const freeze = JSON.parse(await fs.readFile(new URL(freezePath(supplied.kind), import.meta.url)));
  if (supplied.runtimeAuthorized !== true || supplied.revision !== protocol.sourcePin.revision || !/^[a-f0-9]{40}$/.test(supplied.freezeRevision || "") || !equal(supplied.observerHashes, freeze.fileHashes) || !equal(supplied.limits, protocol.limits)) throw Error("Separate exact discovery release required");
  if (await fs.realpath(supplied.source) !== await fs.realpath(protocol.sourcePin.archive)) throw Error("Accepted archive mismatch");
  for (const [name, hash] of Object.entries(freeze.fileHashes)) {
    const committed = execFileSync("git", ["show", supplied.freezeRevision + ":" + name], { timeout: 5e3, maxBuffer: 4 * 1024 * 1024 });
    if (sha(committed) !== hash || sha(await fs.readFile(name)) !== hash) throw Error("Named observer mismatch " + name);
  }
  const release = await verifyRelease(supplied);
  if (sha(await fs.readFile(protocol.sourcePin.integratedVerification)) !== protocol.sourcePin.integratedVerificationSha256) throw Error("Integrated verification mismatch");
  async function files(directory, prefix = "") {
    const result = [];
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      if (entry.isDirectory()) result.push(...await files(path.join(directory, entry.name), relative + "/"));
      else if (entry.isFile()) result.push(relative);
      else throw Error("Unexpected packaged file type");
    }
    return result.sort();
  }
  if (!equal(await files(release.dist), Object.keys(protocol.sourcePin.fileSha256).sort())) throw Error("Exact 25-file membership mismatch");
  for (const [name, hash] of Object.entries(protocol.sourcePin.fileSha256)) if (sha(await fs.readFile(path.join(release.dist, name))) !== hash) throw Error("Accepted Chrome bytes mismatch " + name);
  for (const name of ["src/options/main.tsx", "src/options/Sidebar.tsx", "src/shared/backup/validateBackup.ts", "src/shared/backup/exportBackup.ts", "src/shared/seedPrompts.ts"]) if (!execFileSync("git", ["show", release.revision + ":" + name], { timeout: 5e3, maxBuffer: 4 * 1024 * 1024 }).equals(await fs.readFile(path.join(release.source, name)))) throw Error("Accepted source/archive mismatch " + name);
  if (supplied.supervisor?.runner !== ".product/evaluations/empty-own-backup-v1/run.mjs" || supplied.supervisor.runnerSha256 !== freeze.fileHashes[supplied.supervisor.runner] || supplied.supervisor.sha256 !== freeze.fileHashes[".product/evaluations/v1/run-owned-chromium.py"]) throw Error("Exact shared supervisor descriptor required");
  return release;
}
export {
  released
};
