// Offline-only raw reassessment; process containment must be supplied by the external coordinator.
import fs from 'node:fs/promises';
import { assess, assessStale } from './gates.mjs';
import { sha } from './release.mjs';
const [rawPath, output] = process.argv.slice(2);
if (!output) throw Error('EXACT_RAW NEW_ASSESSMENT required');
const bytes = await fs.readFile(rawPath), raw = JSON.parse(bytes);
const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
const fixture = JSON.parse(await fs.readFile(new URL('./fixture.json', import.meta.url)));
const outcomes = protocol.cases.map((scenario, index) => {
  const record = raw.cases[index];
  if (!record || record.id !== scenario.id) return { id: scenario.id, observationValid: false, passed: false, incomplete: true };
  return { id: scenario.id, ...(scenario.route === 'stale' ? assessStale(record, fixture) : assess(record, scenario, fixture)) };
});
const valid = raw.outcome === 'observed-awaiting-external-process-containment' && !raw.failure &&
  raw.cases.length === protocol.cases.length && raw.cleanup.allDirectProcessesReaped && raw.cleanup.deadlineMet &&
  !raw.cleanup.pendingChildRequiresExternalQuiescence && outcomes.every(o => o.observationValid);
await fs.writeFile(output, JSON.stringify({ kind: protocol.kind, revision: raw.release.revision, rawSha256: sha(bytes),
  validInternalObservation: Boolean(valid), groups: [outcomes.filter(o => o.passed).length, outcomes.length], outcomes,
  acceptance: 'Requires separate exact external105s process-group/editor PID quiescence and owned-root cleanup receipt; no standalone acceptance.'
}, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
