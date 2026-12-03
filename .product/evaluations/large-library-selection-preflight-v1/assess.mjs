// Offline assessment only; a trustworthy unexpected observed result stays a failing prediction.
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
const [directory, output] = process.argv.slice(2);
if (!directory || !output) throw Error('OWNED_RUN_DIRECTORY NEW_ASSESSMENT_JSON required');
const bytes = await fs.readFile(directory + '/raw.json');
const raw = JSON.parse(bytes), containment = JSON.parse(await fs.readFile(directory + '/containment.json'));
const checks = {
  exactRaw: bytes.length <= 1048576 && containment.rawBytes === bytes.length && containment.rawSha256 === createHash('sha256').update(bytes).digest('hex'),
  exactOrder: JSON.stringify(raw.cases?.map(record => record.size)) === '[100,5000]',
  bothComplete: raw.cases?.length === 2 && raw.cases.every(record => record.complete === true && Object.keys(record.checks ?? {}).length > 0 && Object.values(record.checks).every(value => value === true)),
  localDeadline: raw.overallExpired === false && raw.outcome === 'setup-complete-awaiting-external-containment',
  externalOwnership: containment.contained === true && containment.allObservedProfilesMatched === true && containment.exactProfileIdentities?.length === 2 &&
    JSON.stringify(containment.exactProfileIdentities.map(identity => identity.profile).sort()) === JSON.stringify(raw.cases.map(record => record.profilePath).sort()),
  externalCleanup: containment.liveBeforeRemoval === false && containment.liveAfterRemoval === false && containment.residueBeforeRemoval === 0 && containment.ownedParentAbsentAfterRemoval === true,
  externalDeadline: containment.outerDeadlineMet === true && containment.outerExpired === false && containment.interrupted === false && containment.exitCode === 0
};
await fs.writeFile(output, JSON.stringify({ kind: 'Synthetic setup-only assessment', checks, outcome: Object.values(checks).every(Boolean) ? 'pass-setup-only' : 'fail-or-incomplete', timingClaimsAuthorized: false }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
