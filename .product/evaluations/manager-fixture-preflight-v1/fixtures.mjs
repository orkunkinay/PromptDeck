export function navigationFixtures(spec) {
  const date = '2026-01-01T00:00:00.000Z';
  return Object.values(spec.fixture).map(({ content, ...fixture }) => ({
    ...fixture,
    body: content,
    tags: [],
    description: '',
    defaultVersionId: 'v1',
    versions: [{ id: 'v1', promptId: fixture.id, label: 'Original', content,
      changelog: 'Fixture setup', createdBy: 'local user', createdAt: date, isDefault: true }],
    variables: {},
    variants: [],
    createdAt: date,
    updatedAt: date,
    usageCount: 0
  }));
}
