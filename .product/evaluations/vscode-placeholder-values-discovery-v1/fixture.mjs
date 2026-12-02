const stamp = '2026-01-01T00:00:00.000Z';
const cases = [
  { id: 'ordinary', names: ['subject'], values: ['ORDINARY-VALUE'] },
  { id: 'constructor', names: ['constructor'], values: ['CONSTRUCTOR-VALUE'] },
  { id: 'proto', names: ['__proto__'], values: ['PROTO-VALUE'] },
  { id: 'mixed', names: ['subject', '__proto__', 'constructor'], values: ['ORDINARY-MIX', 'PROTO-MIX', 'CONSTRUCTOR-MIX'] },
  { id: 'cancel-proto', names: ['__proto__'], values: [''], cancel: true }
];
export { cases };
export const prompts = cases.map(({id,names}) => {
 const content = names.map(name => '{{'+name+'}}').join('|');
 return {id, command:'/o44-'+id, title:'O44 '+id, description:'Prototype variable discovery', aliases:[],tags:[],body:content,
  variables:Object.fromEntries(names.map(name => [name,{name,required:true,inputKind:'text'}])),
  defaultVersionId:'v1',versions:[{id:'v1',promptId:id,label:'Original',content,changelog:'Fixture',createdAt:stamp,createdBy:'local user',isDefault:true}],
  variants:[],createdAt:stamp,updatedAt:stamp,usageCount:0,useCount:0};
});
