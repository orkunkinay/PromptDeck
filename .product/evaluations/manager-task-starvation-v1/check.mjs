import assert from 'node:assert/strict';
import { idleGate, summarize, operationGaps, decision } from './observer.mjs';
const idle = {
  minCallbacks: 20,
  maxGapMs: 50
};
assert.equal(idleGate({
  ...summarize(Array.from({
    length: 20
  }, (_, i) => i * 16)),
  visibility: 'visible'
}, idle), true);
assert.equal(idleGate({
  count: 19,
  maxGapMs: 16,
  visibility: 'visible'
}, idle), false);
assert.equal(idleGate({
  count: 20,
  maxGapMs: 50,
  visibility: 'visible'
}, idle), true);
assert.equal(idleGate({
  count: 20,
  maxGapMs: 51,
  visibility: 'visible'
}, idle), false);
assert.equal(idleGate({
  count: 20,
  maxGapMs: 16,
  visibility: 'hidden'
}, idle), false);
assert.deepEqual(operationGaps([0, 16, 150, 166], 20, 140), [{
  from: 16,
  to: 150,
  ms: 134,
  overlapMs: 120
}]);
const runs = (a, b, c, d) => [a, b, c, d].map((ms, i) => ({
  size: [100, 5000, 5000, 100][i],
  valid: true,
  operation: {
    maxGapMs: ms
  }
}));
const rule = {
  largeMinimumGapMs: 100,
  controlMultiplier: 2
};
assert.equal(decision(runs(20, 101, 110, 25), rule).reproducible, true);
assert.equal(decision(runs(20, 100, 110, 25), rule).reproducible, false);
assert.equal(decision(runs(60, 120, 130, 50), rule).reproducible, false);
assert.equal(decision(runs(20, 101, 110, 25).slice(0, 3), rule).conclusive, false);
const invalid = runs(20, 101, 110, 25);
invalid[0].valid = false;
assert.equal(decision(invalid, rule).conclusive, false);
console.log('Offline gates and overlap arithmetic pass; no browser launched.');
