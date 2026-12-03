import assert from 'node:assert/strict';
import { genuineReentry, boundedReport } from './checks.mjs';
const own = { pid: 101, claim: '/owned/a' };
const peer = { pid: 202, claim: '/owned/b' };
const trace = {
  faults: [], probes: [{ ownPid: 101, pid: 202, signal: 0, result: true }],
  reentries: [{ ownPid: 101, pid: 202, signal: 0, result: true,
    ownClaim: own.claim, peerClaim: peer.claim, parentReleaseSeen: true }],
  cleanup: [{ claim: own.claim, removed: true, afterReentry: true }]
};
assert.equal(genuineReentry(trace, own, peer), true);
for (const change of [
  x => { x.reentries = []; },
  x => { x.reentries[0].pid = 303; },
  x => { x.reentries[0].parentReleaseSeen = false; },
  x => { x.cleanup[0].afterReentry = false; },
  x => { x.faults.push({ phase: 'wait' }); },
  x => { x.faults.push({ phase: 'publish' }); },
  x => { x.reentries.push(x.reentries[0]); }
]) {
  const altered = structuredClone(trace);
  change(altered);
  assert.equal(genuineReentry(altered, own, peer), false);
}
const normal = boundedReport({ revision: 'synthetic', passed: true }, 0, 1024);
assert.equal(normal.value.passed, true);
for (const [report, captured] of [[{ passed: true }, 1025], [{ passed: true, text: 'x'.repeat(2048) }, 0]]) {
  const stopped = boundedReport(report, captured, 1024);
  assert.equal(stopped.value.passed, false);
  assert.equal(JSON.parse(stopped.bytes).passed, false);
  assert.match(stopped.value.error, /capture cap/);
}
console.log('11 offline assertions groups passed; no CLI/process/browser launches.');
