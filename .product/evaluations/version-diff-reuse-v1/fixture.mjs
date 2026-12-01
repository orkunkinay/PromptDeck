const stamp = '2026-01-01T00:00:00.000Z';
export function fixture(count = 3000) {
  const lines = Array.from({ length: count }, (_, i) => `Step ${i + 1}: inspect synthetic case and record whether the response meets the expected criteria.`);
  const base = lines.join('\n');
  lines[Math.floor(count / 2)] = 'Record one revised synthetic requirement here.';
  const changed = lines.join('\n');
  return { id: 'reuse-comparison', title: 'Synthetic comparison reuse', command: '/reuse-comparison', aliases: [], tags: [],
    description: '', body: changed, defaultVersionId: 'v2', variables: {}, variants: [], createdAt: stamp, updatedAt: stamp,
    usageCount: 0, useCount: 0, versions: [base, changed].map((content, index) => ({ id: `v${index + 1}`,
      promptId: 'reuse-comparison', label: index ? 'Revised' : 'Original', content, changelog: 'Fixed synthetic fixture',
      createdAt: stamp, createdBy: 'local user', isDefault: index === 1 })) };
}
