const stamp = '2026-02-01T00:00:00.000Z';
export const cases = [
  { id: 'search-repeated-proto', command: 'searchPrompt', content: '{{__proto__}}/{{toString}}/{{__proto__}}', names: ['__proto__', 'toString'], values: ['INDEPENDENT-PROTO', 'STRING-REVIEW'], output: 'INDEPENDENT-PROTO/STRING-REVIEW/INDEPENDENT-PROTO' },
  { id: 'copy-mixed-keys', command: 'copyPrompt', content: '{{9-route}}|{{hasOwnProperty}}|{{__proto__}}|{{valueOf}}', names: ['9-route', 'hasOwnProperty', '__proto__', 'valueOf'], values: ['ROUTE-9', 'OWN-ENTRY', 'COPY-PROTO', 'EXACT-VALUE'], output: 'ROUTE-9|OWN-ENTRY|COPY-PROTO|EXACT-VALUE' },
  { id: 'search-cancel-later', command: 'searchPrompt', content: '{{__proto__}} {{valueOf}}', names: ['__proto__', 'valueOf'], values: ['ENTERED-PROTO', 'DISCARDED-VALUE'], cancelAt: 1 },
  { id: 'copy-cancel-first', command: 'copyPrompt', content: '{{__proto__}}', names: ['__proto__'], values: ['CANCELLED-PROTO'], cancelAt: 0 },
  { id: 'search-saved-default', command: 'searchPrompt', content: 'Default {{__proto__}}', names: ['__proto__'], values: ['SAVED-PROTO-DEFAULT'], defaultValues: ['SAVED-PROTO-DEFAULT'], acceptDefault: true, output: 'Default SAVED-PROTO-DEFAULT' },
  { id: 'copy-optional-empty', command: 'copyPrompt', content: '[{{__proto__}}]', names: ['__proto__'], values: [''], defaultValues: ['OPTIONAL-FALLBACK'], optional: true, output: '[]' },
  { id: 'search-required-empty-policy', command: 'searchPrompt', content: 'Keep {{subject}}', names: ['subject'], values: [''], output: 'Keep {{subject}}' }
];
export const prompts = cases.map(spec => ({
  id: spec.id, command: '/independent-' + spec.id, title: 'Independent ' + spec.id, description: 'Native own placeholder value fixture', aliases: [], tags: [], body: spec.content,
  variables: Object.fromEntries(spec.names.map((name, index) => [name, { name, required: !spec.optional, inputKind: 'text', ...(spec.defaultValues ? { defaultValue: spec.defaultValues[index] } : {}) }])),
  defaultVersionId: 'v1', versions: [{ id: 'v1', promptId: spec.id, label: 'Original', content: spec.content, changelog: 'Fixture', createdAt: stamp, createdBy: 'local user', isDefault: true }],
  variants: [], createdAt: stamp, updatedAt: stamp, usageCount: 4, useCount: 4
}));
