const stamp = '2026-01-01T00:00:00.000Z';

export const cases = [
  { id: 'ordinary', names: ['subject'], values: ['ORDINARY-VALUE'], expected: 'ORDINARY-VALUE' },
  { id: 'constructor', names: ['constructor'], values: ['CONSTRUCTOR-VALUE'], expected: 'CONSTRUCTOR-VALUE' },
  { id: 'proto', names: ['__proto__'], values: ['PROTO-VALUE'], expected: 'PROTO-VALUE' },
  { id: 'mixed', names: ['subject', '__proto__', 'constructor'], values: ['ORDINARY-MIX', 'PROTO-MIX', 'CONSTRUCTOR-MIX'], expected: 'ORDINARY-MIX|PROTO-MIX|CONSTRUCTOR-MIX' },
  { id: 'repeated-proto', names: ['__proto__'], values: ['REPEATED-VALUE'], content: '{{__proto__}}|{{__proto__}}', expected: 'REPEATED-VALUE|REPEATED-VALUE' },
  { id: 'cancel-proto', names: ['__proto__'], values: [''], expected: '', cancel: true },
  { id: 'ordinary-default', names: ['subject'], values: ['DEFAULT-VALUE'], defaults: { subject: 'DEFAULT-VALUE' }, keepInitial: true, expected: 'DEFAULT-VALUE' },
  { id: 'proto-overrides-default', names: ['__proto__'], values: ['ENTERED-OVERRIDE'], defaults: Object.fromEntries([['__proto__', 'STORED-FALLBACK']]), expected: 'ENTERED-OVERRIDE' },
  { id: 'optional-empty', names: ['subject'], values: [''], optional: true, expected: '' }
];

export const prompts = cases.map(specification => {
  const { id, names, defaults = {}, optional = false } = specification;
  const content = specification.content ?? names.map(name => '{{' + name + '}}').join('|');
  return {
    id, command: '/o44-' + id, title: 'O44 ' + id, description: 'Native placeholder value fixture',
    aliases: [], tags: [], body: content,
    variables: Object.fromEntries(names.map(name => [name, {
      name, required: !optional, inputKind: 'text',
      ...(Object.hasOwn(defaults, name) ? { defaultValue: defaults[name] } : {})
    }])),
    defaultVersionId: 'v1',
    versions: [{
      id: 'v1', promptId: id, label: 'Original', content, changelog: 'Fixture',
      createdAt: stamp, createdBy: 'local user', isDefault: true
    }],
    variants: [], createdAt: stamp, updatedAt: stamp, usageCount: 0, useCount: 0
  };
});
