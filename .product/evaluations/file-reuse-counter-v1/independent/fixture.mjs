const stamp = '2026-03-12T13:00:00.000Z';
export const settings = {
  schemaVersion: 1, theme: 'dark', trigger: ';;', insertionMode: 'prefer-direct', disabledHosts: ['synthetic.test'],
  favoritePromptIdsByHost: {}, rememberVariableValues: false, telemetryEnabled: false
};
export const cases = [
  { id: 'native-count-missing', title: 'Native missing counter', usageCount: 7, expected: [[8, 8], [9, 9]] },
  { id: 'native-count-zero', title: 'Native zero counter', usageCount: 3, useCount: 0, expected: [[4, 4], [5, 5]] },
  { id: 'native-count-positive', title: 'Native positive counter', usageCount: 2, useCount: 11, expected: [[3, 12], [4, 13]] }
];
export const prompts = cases.map(specification => {
  const body = 'NATIVE Ω ' + specification.id + '\nsecond line';
  const prompt = {
    id: specification.id, title: specification.title, command: '/' + specification.id,
    aliases: ['/alias-' + specification.id], tags: ['native-counter'], description: 'Independent exact usage fixture',
    body, defaultVersionId: 'v2',
    versions: [{ id: 'v1', promptId: specification.id, label: 'Earlier', content: 'HISTORICAL ' + specification.id,
      changelog: 'Earlier fixture', createdAt: stamp, createdBy: 'local user', isDefault: false },
    { id: 'v2', promptId: specification.id, label: 'Current', content: body, changelog: 'Current fixture',
      createdAt: stamp, createdBy: 'local user', isDefault: true }],
    variants: [], variables: {}, createdAt: stamp, updatedAt: stamp, usageCount: specification.usageCount
  };
  if (Object.hasOwn(specification, 'useCount')) prompt.useCount = specification.useCount;
  return prompt;
});
