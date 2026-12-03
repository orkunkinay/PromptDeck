// Offline pure negative controls; authored only, not executed during preparation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compactProbe } from './probe.mjs';
const snapshot = prompts => ({ prompts, native: { prompts, meta: [], stores: ['meta', 'prompts'], version: 1 }, settings: {}, storage: {} });
test('own undefined array property changes ordered and canonical native fingerprints', async () => {
  const plain = [{ id: 'one', aliases: [], body: 'unchanged' }];
  const extra = structuredClone(plain); extra.extra = undefined;
  const a = await compactProbe({ expected: snapshot(plain), targetId: 'one' });
  const b = await compactProbe({ expected: snapshot(extra), targetId: 'one' });
  assert.notEqual(a.nativeOrderedSha256, b.nativeOrderedSha256);
  assert.notEqual(a.nativeOwnShapeSha256, b.nativeOwnShapeSha256);
  assert.equal(a.commandTokensSha256, b.commandTokensSha256);
});
test('nested array undefined property and record omission cannot disappear', async () => {
  const plain = [{ id: 'one', aliases: [], body: 'unchanged' }];
  const extra = structuredClone(plain); extra[0].aliases.extra = undefined;
  const omitted = structuredClone(plain); omitted[0].optional = undefined;
  const a = await compactProbe({ expected: snapshot(plain), targetId: 'one' });
  for (const prompts of [extra, omitted]) {
    const b = await compactProbe({ expected: snapshot(prompts), targetId: 'one' });
    assert.notEqual(a.nativeOwnShapeSha256, b.nativeOwnShapeSha256);
  }
});
