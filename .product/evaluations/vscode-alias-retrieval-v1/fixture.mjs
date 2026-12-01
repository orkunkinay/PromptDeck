const stamp = '2026-01-01T00:00:00.000Z';
function prompt(id, title, command, aliases, description, content) {
  return { id, title, command, aliases, description, tags: [], body: content, defaultVersionId: 'v2',
    versions: ['KNOWN-V1', content].map((text, index) => ({ id: `v${index + 1}`, promptId: id,
      label: index ? 'Current' : 'Earlier', content: text, changelog: 'Fixture', createdAt: stamp,
      createdBy: 'local user', isDefault: index === 1 })), variants: [], variables: {},
    createdAt: stamp, updatedAt: stamp, usageCount: 0, useCount: 0 };
}
const owner = prompt('review-patch', 'Review patch', '/review-patch', ['/gatecheck', '/qxroute'], 'Careful code assessment', 'KNOWN-V2');
owner.variants = [{ id: 'brief', promptId: owner.id, name: 'Brief', suffix: 'brief', content: 'KNOWN-BRIEF', createdAt: stamp, updatedAt: stamp }];
export const prompts = [owner,
  prompt('gatecheck-tools', 'Tools note', '/gatecheck-tools', [], 'Tool reference', 'DECOY-CANONICAL'),
  prompt('plain-note', 'Plain note', '/plain-note', [], 'Reference /gatecheck for a separate task', 'DECOY-DESCRIPTION')];
