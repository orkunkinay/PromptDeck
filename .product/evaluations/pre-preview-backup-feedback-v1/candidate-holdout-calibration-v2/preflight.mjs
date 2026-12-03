import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual as equal } from "node:util";
import { verifyRelease, sha } from "../../popup-library-readiness-discovery-v1/preflight.mjs";
async function released(file, protocol) {
  const supplied = JSON.parse(await fs.readFile(file));
  if (supplied.kind !== "One O108 calibrated populated dirty-editor feedback holdout") throw Error("Exact O108 populated holdout release kind required");
  const freeze = JSON.parse(await fs.readFile(new URL("./freeze.json", import.meta.url)));
  if (supplied.runtimeAuthorized !== true || !/^[a-f0-9]{40}$/.test(supplied.freezeRevision || "") || !equal(supplied.observerHashes, freeze.fileHashes) || !equal(supplied.limits, protocol.limits)) throw Error("Separate exact runtime release required");
  for (const [name, hash] of Object.entries(freeze.fileHashes)) {
    const committed = execFileSync("git", ["show", supplied.freezeRevision + ":" + name], { timeout: 5e3, maxBuffer: 4 * 1024 * 1024 });
    if (sha(await fs.readFile(name)) !== hash || sha(committed) !== hash) throw Error("Frozen observer mismatch " + name);
  }
  if (supplied.arm !== "candidate" || supplied.revision !== protocol.candidateRevision || supplied.candidateVerificationPath !== protocol.candidateVerificationPath || !freeze.fileHashes[supplied.candidateVerificationPath]) throw Error("Exact frozen candidate verification required");
  const proofBytes = await fs.readFile(supplied.candidateVerificationPath);
  if (sha(proofBytes) !== supplied.candidateVerificationSha256 || freeze.fileHashes[supplied.candidateVerificationPath] !== supplied.candidateVerificationSha256) throw Error("Exact candidate verification receipt required");
  const proof = JSON.parse(proofBytes);
  if (proof.verified !== true || proof.revision !== supplied.revision || await fs.realpath(proof.source) !== await fs.realpath(supplied.source)) throw Error("Released candidate identity mismatch");
  const dist = path.join(proof.source, "dist"), hashes = proof.chrome?.fileSha256;
  if (!hashes || Object.keys(hashes).length === 0) throw Error("Complete browser package proof required");
  async function files(directory, prefix = "") {
    const result = [];
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      if (entry.isDirectory()) result.push(...await files(path.join(directory, entry.name), relative + "/"));
      else if (entry.isFile()) result.push(relative);
      else throw Error("Unexpected package file type");
    }
    return result.sort();
  }
  if (!equal(await files(dist), Object.keys(hashes).sort())) throw Error("Browser package membership mismatch");
  for (const [name, hash] of Object.entries(hashes)) if (sha(await fs.readFile(path.join(dist, name))) !== hash) throw Error("Package byte mismatch " + name);
  const manifest = JSON.parse(await fs.readFile(path.join(dist, "manifest.json")));
  const popup = manifest.action.default_popup;
  const popupHtml = await fs.readFile(path.join(dist, popup), "utf8");
  const popupModule = popupHtml.match(/src="([^"]+\.js)"/)?.[1]?.replace(/^\//, "");
  if (!popupModule || !hashes[popupModule]) throw Error("Missing popup module identity");
  const release = await verifyRelease({ ...supplied, optionsSha256: proof.optionsSha256, popupSha256: hashes[popupModule], executableSha256: proof.chromiumSha256 });
  const worker = manifest.background?.service_worker;
  const workerPath = typeof worker === "string" ? path.resolve(dist, worker) : "";
  if (!workerPath.startsWith(dist + path.sep) || !hashes[worker] || sha(await fs.readFile(workerPath)) !== hashes[worker]) throw Error("Exact worker mismatch");
  const sourceHashes = {};
  for (const name of ["src/options/main.tsx", "src/options/ImportPreviewModal.tsx", "src/shared/backup/validateBackup.ts", "src/shared/backup/importPlan.ts", "src/background/index.ts", "src/options/Sidebar.tsx", "src/shared/backup/parseBackup.ts", "src/shared/backup/migrateBackup.ts"]) {
    const committed = execFileSync("git", ["show", release.revision + ":" + name], { timeout: 5e3, maxBuffer: 4 * 1024 * 1024 });
    if (!committed.equals(await fs.readFile(path.join(release.source, name)))) throw Error("Source/archive mismatch " + name);
    sourceHashes[name] = sha(committed);
  }
  if (supplied.supervisor?.runner !== ".product/evaluations/pre-preview-backup-feedback-v1/candidate-holdout-calibration-v2/run.mjs" || supplied.supervisor.runnerSha256 !== freeze.fileHashes[supplied.supervisor.runner] || supplied.supervisor.sha256 !== freeze.fileHashes[".product/evaluations/v1/run-owned-chromium.py"]) throw Error("Exact supervisor descriptor required");
  return { ...release, sourceHashes, manifestSha256: hashes["manifest.json"], backgroundSha256: hashes[worker], candidateVerificationSha256: sha(proofBytes) };
}
export {
  released
};
