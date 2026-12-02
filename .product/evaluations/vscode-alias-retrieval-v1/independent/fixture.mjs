const stamp = '2026-02-03T12:00:00.000Z';
function prompt(id, title, command, aliases, description, content) {
  return { id, title, command, aliases, description, tags: [], body: content, defaultVersionId: 'v2',
    versions: ['OLD-AUDIT', content].map((text, index) => ({ id: `v${index + 1}`, promptId: id,
      label: index ? 'Current' : 'Earlier', content: text, changelog: 'Independent fixture', createdAt: stamp,
      createdBy: 'local user', isDefault: index === 1 })), variants: [], variables: {},
    createdAt: stamp, updatedAt: stamp, usageCount: 0, useCount: 0 };
}
const owner = prompt('release-audit', 'Release audit', '/release-audit', ['/shipgate', '/jzreview'], 'Assess rollout hazards', 'CURRENT-AUDIT');
owner.variants = [{ id: 'compact', promptId: owner.id, name: 'Compact', suffix: 'compact', content: 'COMPACT-AUDIT', createdAt: stamp, updatedAt: stamp }];
export const prompts = [
  owner,
  prompt('shipgate-kit', 'Deployment tools', '/shipgate-kit', [], 'Operational reference', 'PREFIX-DECOY'),
  prompt('reference-note', 'Reference note', '/reference-note', [], 'Use /shipgate for a separate checklist', 'DETAIL-DECOY')
];
