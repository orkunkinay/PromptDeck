import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { fileURLToPath } from 'node:url';

export const sourcePin = {
  revision: '05b73b5e5ff4ab7baf182aad9af7d59fd2ae38ad',
  file: 'src/shared/storage/promptRepository.ts',
  sha256: 'fead275b48f1aa357c614109f228684b6f95f9f3a2ed8d97d76d4fcab317075c'
};
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const canonical = values => [...values].sort((a, b) => a.id.localeCompare(b.id));
// Actual O86 normalizedCommandSet + toStoredPrompt. Fixtures already have canonical slash commands/aliases.
// Preserve every public field; add exactly the derived database index and reject all other differences.
export const expectedStored = prompt => ({ ...prompt, commandTokens: [...new Set([prompt.command, ...prompt.aliases].map(value => value.toLowerCase()))] });
export const exactStored = (actual, expected) => equal(canonical(actual), canonical(expected.map(expectedStored)));
export function score(raw, fixture) {
  const source = execFileSync('git', ['show', `${sourcePin.revision}:${sourcePin.file}`]);
  if (hash(source) !== sourcePin.sha256) throw Error('Source proof mismatch');
  const arms = raw.arms.map(arm => {
    const after = arm.states.at(-1);
    const expected = arm.mode === 'replace' ? fixture.backup.data.prompts : [...fixture.beforePrompts, ...fixture.backup.data.prompts];
    const originalChecks = { ...arm.checks };
    const checks = { ...originalChecks, exactRawSavedPrompts: exactStored(after.storage.rawPrompts, expected) };
    return { id: arm.id, originalChecks, originalPassed: Object.values(originalChecks).every(Boolean), calibratedChecks: checks, calibratedPassed: Object.values(checks).every(Boolean) };
  });
  const valid = !raw.observerFailure && !raw.closeFailure && raw.cleanup.closeCompleted && raw.cleanup.profilesRemoved && !raw.cleanup.deadlineHit && equal(arms.map(a => a.id), fixture.arms.map(a => a.id));
  return { kind: 'Prospectively frozen persisted-index scorer v2', sourcePin, rawObserverSourceUnchanged: true, validCompleteSequence: valid, originalPassed: arms.filter(a => a.originalPassed).length, calibratedPassed: arms.filter(a => a.calibratedPassed).length, total: fixture.arms.length, allPassed: valid && arms.every(a => a.calibratedPassed), arms };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const [input, output] = process.argv.slice(2);
  if (!output) throw Error('INPUT_JSON_OR_GZIP NEW_OUTPUT required');
  const encoded = fs.readFileSync(input); const bytes = input.endsWith('.gz') ? gunzipSync(encoded) : encoded;
  const fixtureBytes = fs.readFileSync(new URL('./fixture.json', import.meta.url));
  const result = { ...score(JSON.parse(bytes), JSON.parse(fixtureBytes)), rawSha256: hash(bytes), rawEncodedSha256: hash(encoded), fixtureSha256: hash(fixtureBytes), scorerSha256: hash(fs.readFileSync(fileURLToPath(import.meta.url))) };
  fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ valid: result.validCompleteSequence, original: [result.originalPassed, result.total], calibrated: [result.calibratedPassed, result.total], rawSha256: result.rawSha256 }));
}
