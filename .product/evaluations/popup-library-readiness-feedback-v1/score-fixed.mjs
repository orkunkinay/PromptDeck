import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual as equal } from 'node:util';

const loading = 'Loading recent prompts…';
const empty = 'No saved prompts yet. Open manager to create one.';
const failure = 'Couldn’t load recent prompts. Open manager to check your library.';
const ready = '2 recent prompts available.';
const [baselinePath, observationPath] = process.argv.slice(2);
if (!observationPath) throw new Error('Usage: score-fixed.mjs BASELINE_RAW OBSERVATION_RAW');

const bytes = readFileSync(observationPath);
const raw = JSON.parse(bytes);
const baseline = JSON.parse(readFileSync(baselinePath));
const caseIds = ['populated', 'completed-empty-seeded', 'bounded-native-pending', 'popup-only-native-version-error'];
const cases = new Map((raw.results ?? []).map(record => [record.id, record]));
const original = new Map(baseline.results.map(record => [record.id, record]));
const expectedTrigger = 'Type “!?” in an editor.';

function hasStatus(state, message, visibility) {
  if (!state || state.live.length !== 1 || !state.ax.some(node => node.role === 'status')) return false;
  const [live] = state.live;
  if (live.role !== 'status' || live.text.trim() !== message) return false;
  const isVisible = live.rect.width > 1 && live.rect.height > 1;
  return visibility === 'visible' ? isVisible && live.rect.x >= 0 &&
    live.rect.x + live.rect.width <= state.geometry.viewportWidth : !isVisible;
}

function sameReadyLayout(observed, previous) {
  return equal(observed?.rows, previous.rows) && equal(observed?.manager?.rect, previous.manager.rect);
}

const expectedStatuses = {
  populated: record => hasStatus(record.states[0], ready, 'hidden') && sameReadyLayout(record.states[0], original.get(record.id).states[0]),
  'completed-empty-seeded': record => hasStatus(record.states[0], empty, 'visible') && record.states[0].rows.length === 0,
  'bounded-native-pending': record => record.pendingGateProved && hasStatus(record.states[0], loading, 'visible') &&
    record.states[0].rows.length === 0 && hasStatus(record.states.at(-1), ready, 'hidden') &&
    sameReadyLayout(record.states.at(-1), original.get(record.id).states.at(-1)),
  'popup-only-native-version-error': record => hasStatus(record.states[0], failure, 'visible') &&
    record.states[0].rows.length === 0 && record.managerRecovered === true
};

const groups = caseIds.map(id => {
  const record = cases.get(id);
  const actualBoundary = record?.fixtureGatesComplete && record.exactSetupIdentityVerified &&
    !record.failure && !record.stopped && record.durableUnchanged && record.guardsIntact &&
    record.closed && record.closeEvent && record.blockedRequests.length === 0 && record.dialogs.length === 0;
  const knownRoute = actualBoundary && record.popupTask.openManagerUsable && record.states.every(state =>
    state.manager?.centerHit && state.geometry.viewportWidth === 320 && state.geometry.scrollWidth === 320 &&
    state.text.includes(expectedTrigger));
  const status = Boolean(knownRoute && expectedStatuses[id](record));
  const noUnhandledError = Boolean(actualBoundary && record.errors.length === 0);
  return { id, validObservation: Boolean(actualBoundary), unchangedRoute: Boolean(knownRoute), status, noUnhandledError,
    passed: status && noUnhandledError };
});

const validObservation = groups.every(group => group.validObservation) && raw.results.length === caseIds.length &&
  raw.cleanup.ownedProfilesRemoved && !raw.cleanup.error && !raw.observerFailure;
const count = key => [groups.filter(group => group[key]).length, groups.length];
const degraded = groups.filter(group => group.id !== 'populated');
console.log(JSON.stringify({
  kind: 'Prospective matched popup readiness feedback score',
  revision: raw.release.revision, rawSha256: createHash('sha256').update(bytes).digest('hex'),
  runnerSha256: raw.runnerSha256, validObservation: Boolean(validObservation),
  groups: count('passed'), statusOutcomes: count('status'), unchangedRoute: count('unchangedRoute'),
  degradedVisibleDistinctions: [degraded.filter(group => group.status).length, degraded.length],
  noUnhandledError: count('noUnhandledError'), outcomes: groups
}, null, 2));
if (!validObservation) process.exitCode = 1;
