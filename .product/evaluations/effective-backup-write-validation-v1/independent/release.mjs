import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual as equal } from "node:util";
import { verifyRelease, sha } from "../../popup-library-readiness-discovery-v1/preflight.mjs";
async function released(file) {
  const supplied = JSON.parse(await fs.readFile(file));
  const freeze = JSON.parse(await fs.readFile(new URL("./freeze.json", import.meta.url)));
  if (supplied.runtimeAuthorized !== true || !["baseline", "candidate"].includes(supplied.arm) || !/^[a-f0-9]{40}$/.test(supplied.freezeRevision || "") || !equal(supplied.observerHashes, freeze.fileHashes)) throw Error("Separate exact runtime release and named observer freeze required");
  for (const [name, hash] of Object.entries(freeze.fileHashes)) {
    const committed = execFileSync("git", ["show", supplied.freezeRevision + ":" + name], { timeout: 5e3, maxBuffer: 4 * 1024 * 1024 });
    if (sha(committed) !== hash || sha(await fs.readFile(name)) !== hash) throw Error("Frozen observer mismatch " + name);
  }
  const fixture = JSON.parse(await fs.readFile(new URL("./fixture.json", import.meta.url)));
  if (!equal(supplied.limits, fixture.limits)) throw Error("Exact frozen execution limits required");
  if (supplied.supervisor?.runner !== ".product/evaluations/effective-backup-write-validation-v1/independent/run.mjs" || supplied.supervisor.runnerSha256 !== freeze.fileHashes[supplied.supervisor.runner] || supplied.supervisor.sha256 !== freeze.fileHashes[".product/evaluations/v1/run-owned-chromium.py"]) throw Error("Exact shared supervisor descriptor required");
  const release = await verifyRelease(supplied);
  for (const name of ["src/options/main.tsx", "src/background/index.ts", "src/shared/backup/importPlan.ts"]) if (!supplied.sourceHashes?.[name]) throw Error("Missing released source " + name);
  for (const [name, hash] of Object.entries(supplied.sourceHashes)) {
    const committed = execFileSync("git", ["show", release.revision + ":" + name], { timeout: 5e3, maxBuffer: 4 * 1024 * 1024 });
    if (sha(committed) !== hash || !committed.equals(await fs.readFile(path.join(release.source, name)))) throw Error("Source/archive mismatch " + name);
  }
  const manifestBytes = await fs.readFile(path.join(release.dist, "manifest.json"));
  const worker = JSON.parse(manifestBytes).background?.service_worker;
  const workerPath = typeof worker === "string" ? path.resolve(release.dist, worker) : "";
  if (!/^[a-f0-9]{64}$/.test(supplied.manifestSha256 || "") || !/^[a-f0-9]{64}$/.test(supplied.backgroundSha256 || "") || !workerPath.startsWith(release.dist + path.sep) || sha(manifestBytes) !== supplied.manifestSha256 || sha(await fs.readFile(workerPath)) !== supplied.backgroundSha256) throw Error("Exact manifest/worker mismatch");
  for (const [page, hash] of [[release.optionsPage, supplied.optionsHtmlSha256], [release.popupPage, supplied.popupHtmlSha256]]) if (sha(await fs.readFile(path.join(release.dist, page))) !== hash) throw Error("Exact HTML mismatch");
  return { ...release, worker };
}
export {
  released
};
