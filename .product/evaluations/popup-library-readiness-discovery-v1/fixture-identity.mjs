import assert from 'node:assert/strict';

export function expectedStoredPrompts(fixtures) {
  return fixtures.map(prompt => ({
    ...prompt,
    commandTokens: [...new Set([prompt.command, ...prompt.aliases].map(value => value.toLowerCase()))]
  }));
}

export function assertNativeSetup(snapshot, fixtures, seedMarker = 'seeded') {
  const byId = prompts => [...prompts].sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual([...snapshot.stores].sort(), ['meta', 'prompts']);
  assert(Number.isInteger(snapshot.version) && snapshot.version >= 1, 'Actual native version required');
  assert.deepEqual(snapshot.meta, [{ key: seedMarker, value: true }], 'Exact completed seed metadata required');
  assert.deepEqual(byId(snapshot.prompts), byId(expectedStoredPrompts(fixtures)), 'Exact complete durable fixture mismatch');
}
