const stamp='2026-01-01T00:00:00.000Z';
export const defaults={
 schemaVersion:1,theme:'system',trigger:';;',insertionMode:'prefer-direct',disabledHosts:[],
 favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false
};
export const currentSettings={
 ...defaults,theme:'dark',trigger:'::',disabledHosts:['current.invalid'],
 favoritePromptIdsByHost:{'current.invalid':['current-owned']},rememberVariableValues:false
};
function prompt(id,content){
 return {
  id,title:'Independent '+id,command:'/'+id,aliases:['/'+id+'-alias'],tags:['independent'],description:'Owned settings preflight fixture',
  body:content,defaultVersionId:'v2',
  versions:[
   {id:'v1',promptId:id,label:'Earlier',content:'EARLIER-'+id+'\n',changelog:'Earlier exact history',createdAt:stamp,createdBy:'local user',isDefault:false},
   {id:'v2',promptId:id,label:'Default',content,changelog:'Default exact history',createdAt:stamp,createdBy:'local user',isDefault:true}
  ],
  variants:[{id:id+'-short',promptId:id,name:'Short',suffix:'short',content:'SHORT-'+id,description:'Exact variant',createdAt:stamp,updatedAt:stamp}],
  variables:{},createdAt:stamp,updatedAt:stamp,usageCount:4,useCount:4
 };
}
export const currentPrompt=prompt('current-owned','CURRENT-EXACT-BODY Ω\n');
export const incomingPrompt=prompt('incoming-owned','INCOMING-EXACT-BODY β\n');
export function backup(settings,legacy=false){
 return {
  kind:'promptdeck.backup',schemaVersion:legacy?0:1,appVersion:'0.1.0',exportedAt:stamp,
  data:{prompts:[structuredClone(incomingPrompt)],...(settings===undefined?{}:{settings})}
 };
}
export const validSettings={
 ...defaults,theme:'light',trigger:'@@',insertionMode:'ask',
 disabledHosts:['incoming.invalid'],favoritePromptIdsByHost:{'incoming.invalid':['incoming-owned']},rememberVariableValues:true
};
export const settingsCases={
 favoriteNumber:{...validSettings,favoritePromptIdsByHost:{'independent.invalid':[17]}},
 rememberString:{...validSettings,rememberVariableValues:'yes'},
 insertionUnknown:{...validSettings,insertionMode:'replace-directly'},
 partial:{theme:'light'},
 legacyEmpty:{trigger:'',insertionMode:'ask'},
 unknownTelemetry:{theme:'dark',telemetryEnabled:true,futurePreference:{value:'retained'}},
 omitted:undefined
};
