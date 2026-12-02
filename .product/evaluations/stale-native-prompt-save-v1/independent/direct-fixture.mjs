const stamp = '2026-05-13T09:00:00.000Z';
export const prompts = [{
  id: 'portable-origin', title: 'Portable origin', command: '/portable-origin', aliases: ['/portable-alias'],
  tags: ['explicit-file-api'], description: 'Direct provider compatibility fixture', body: 'DIRECT-BASE\n',
  defaultVersionId: 'v1', versions: [{id:'v1',promptId:'portable-origin',label:'Original',content:'DIRECT-BASE\n',changelog:'Fixture',createdAt:stamp,createdBy:'local user',isDefault:true}],
  variables: {}, variants: [], createdAt: stamp, updatedAt: stamp, usageCount: 0
}];
