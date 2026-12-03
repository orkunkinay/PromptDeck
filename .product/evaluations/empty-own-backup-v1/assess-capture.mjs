import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { assess, finalize } from './gates.mjs';

const [directory, output] = process.argv.slice(2);
if (!directory || !output) throw Error('OWNED_CAPTURE_DIRECTORY NEW_ASSESSMENT required');
const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const capture = await fs.realpath(directory);
const rawPath = path.join(capture, 'raw.json');
if ((await fs.stat(rawPath)).size > protocol.limits.rawBytes) throw Error('Raw capture exceeds the registered budget');
const bytes = await fs.readFile(rawPath);
const raw = JSON.parse(bytes);
const outer = JSON.parse(await fs.readFile(path.join(capture, 'containment.json')));
const profile = outer.exactProfileIdentities?.[0]?.profile;
const rawSha256 = sha(bytes);

const containment = {
  exactRaw: outer.rawBytes === bytes.length && outer.rawSha256 === rawSha256,
  exactProfile: outer.exactProfileIdentities?.length === 1 && outer.allObservedProfilesMatched === true && profile === raw.ownedProfile,
  quiescentAndRemoved: outer.liveBeforeRemoval === false && outer.liveAfterRemoval === false &&
    outer.ownedParentAbsentAfterRemoval === true && outer.residueBeforeRemoval === 0 && outer.contained === true,
  deadline: outer.outerMs === protocol.limits.outerMs && outer.outerDeadlineMet === true &&
    outer.outerExpired === false && outer.interrupted === false && outer.wallMs <= protocol.limits.outerMs,
  processExit: outer.exitCode === 0
};
const exports = {};
for (const kind of ['populated', 'empty']) {
  const selected = raw.exports?.[kind];
  const expectedPath = selected && path.join(capture, 'downloads', kind, path.basename(selected.filename));
  if (!selected || selected.path !== expectedPath) continue;
  const stat = await fs.lstat(expectedPath).catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  if (!stat?.isFile() || stat.size !== selected.bytes || (stat.mode & 0o777) !== selected.mode) continue;
  const file = await fs.readFile(expectedPath);
  if (!file.equals(Buffer.from(selected.text, 'utf8')) || sha(file) !== selected.sha256) continue;
  exports[kind] = { filename: selected.filename, path: expectedPath, sha256: selected.sha256, bytes: file.length,
    savedTrigger: selected.backup.data.settings.trigger, promptCount: selected.backup.data.prompts.length };
}

let product = null;
let assessmentFault;
if (raw.states?.some(state => state.label === 'emptyOutcome')) {
  try {
    product = assess(raw, protocol);
  } catch (error) {
    assessmentFault = error.message;
  }
}
const validity = finalize({ ...raw, assessment: product });
const evidenceMatchesRun = Boolean(product && equal(product, raw.assessment) && equal(validity, raw.validity));
const verified = Object.values(containment).every(Boolean) && Object.keys(exports).length === 2 &&
  evidenceMatchesRun && validity.validObservation && raw.release?.revision === protocol.sourcePin.revision;
const result = {
  kind: 'Exact browser own-backup observation and isolation assessment',
  revision: raw.release?.revision, rawSha256, rawBytes: bytes.length, wallMs: outer.wallMs,
  containment, exports, product, validity, evidenceMatchesRun, verified,
  outcome: verified ? product.classification : 'incomplete-observation', failure: raw.failure, assessmentFault
};
await fs.writeFile(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
console.log(JSON.stringify({ outcome: result.outcome, verified, wallMs: result.wallMs, rawSha256 }));
