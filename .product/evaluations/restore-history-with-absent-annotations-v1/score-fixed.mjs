import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual as equal } from 'node:util';
import { expectedStoredPrompts } from '../popup-library-readiness-discovery-v1/fixture-identity.mjs';

const [path] = process.argv.slice(2);
if (!path) throw new Error('Usage: score-fixed.mjs OBSERVATION_RAW');
const fixtureRoot = new URL('../backup-history-metadata-discovery-v1/', import.meta.url);
const fixtures = JSON.parse(readFileSync(new URL('fixtures.json', fixtureRoot)));
const bytes = readFileSync(path);
const raw = JSON.parse(bytes);
const hash = value => createHash('sha256').update(value).digest('hex');
const order = rows => [...rows].sort((a, b) => a.id.localeCompare(b.id));
const exact = (actual, expected) => Array.isArray(actual) && equal(order(actual), order(expected));

function checkCase(fixture, record) {
  const input = readFileSync(new URL(fixture.file, fixtureRoot));
  if (hash(input) !== fixture.sha256) throw new Error(`Frozen fixture changed: ${fixture.id}`);
  const [incoming] = JSON.parse(input).data.prompts;
  const records = [fixtures.incumbent, incoming];
  const before = record?.states.find(state => state.label === 'before-file');
  const after = record?.states.at(-1);
  const [replacement] = record?.observation?.mutations ?? [];
  const exactCLI = record?.cli?.exactSetup && record.cli.import.status === 0 && record.cli.export?.status === 0 &&
    exact(record.cli.after.prompts, records) && exact(record.cli.exported?.data.prompts, records) &&
    equal(record.cli.after.settings, fixtures.settings) && equal(record.cli.exported?.data.settings, fixtures.settings) &&
    record.cli.reuse.status === 0 && record.cli.reuse.stdout === incoming.versions.find(version => version.id === incoming.defaultVersionId).content &&
    record.cli.olderReuse.status === 0 && record.cli.olderReuse.stdout === incoming.versions.find(version => version.id === 'v1').content;
  const actualBoundary = record?.previewAppeared === true && record.fileReads.some(read => read.bytes === input.length && read.completedAt) &&
    record.observation?.mutations.length === 1 && replacement?.message.type === 'PROMPTS_REPLACE_ALL' &&
    exact(replacement.message.expectedPrompts, [fixtures.incumbent]) && exact(replacement.message.prompts, records) &&
    typeof replacement.reply?.ok === 'boolean';
  const clean = record?.closed && record.closeEvent && !record.failure && !record.caseExpired &&
    record.errors.length === 0 && record.dialogs.length === 0 && record.blockedRequests.length === 0 &&
    record.states.every(state => state.ui.guard.intact && state.ui.guard.calls.length === 0);
  const setup = exact(before?.prompts, [fixtures.incumbent]) && exact(before?.raw.prompts, expectedStoredPrompts([fixtures.incumbent])) &&
    equal(before.settings, fixtures.settings) && equal(before.storage['promptdeck.settings'], fixtures.settings);
  const valid = Boolean(exactCLI && actualBoundary && clean && setup);
  const recovery = after?.storage['promptdeck:last-pre-import-backup'];
  const recoveryData = typeof recovery === 'string' ? JSON.parse(recovery).data : null;
  const knownRecovery = Boolean(valid && exact(recoveryData?.prompts, [fixtures.incumbent]) && equal(recoveryData?.settings, fixtures.settings));
  const completeHistory = Boolean(valid && exact(after.prompts, records) && exact(after.raw.prompts, expectedStoredPrompts(records)) &&
    equal(after.raw.meta, before.raw.meta) && equal(after.settings, fixtures.settings) && equal(after.storage['promptdeck.settings'], fixtures.settings));
  const acknowledged = Boolean(valid && replacement.reply.ok === true);
  const successVisible = Boolean(valid && after.ui.text.includes('Import complete:') && !after.ui.text.includes('The import outcome could not be confirmed'));
  return { id: fixture.id, validObservation: valid, acknowledged, completeHistory, knownRecovery, successVisible,
    passed: acknowledged && completeHistory && knownRecovery && successVisible };
}

const outcomes = fixtures.cases.map((fixture, index) => {
  const record = raw.cases?.[index];
  return checkCase(fixture, record?.id === fixture.id ? record : null);
});
const validObservation = !raw.observerFailure && raw.cleanup?.ownedProfilesRemoved === true &&
  raw.cases.length === fixtures.cases.length && outcomes.every(outcome => outcome.validObservation);
const count = key => [outcomes.filter(outcome => outcome[key]).length, outcomes.length];
console.log(JSON.stringify({ kind: 'Matched version annotation restoration score', revision: raw.release.revision,
  rawSha256: hash(bytes), validObservation, groups: count('passed'), acknowledged: count('acknowledged'),
  completeHistory: count('completeHistory'), knownRecovery: count('knownRecovery'), successVisible: count('successVisible'), outcomes }, null, 2));
if (!validObservation) process.exitCode = 1;
