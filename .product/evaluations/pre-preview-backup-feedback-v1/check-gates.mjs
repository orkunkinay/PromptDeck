import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {assess,finalize} from './gates.mjs';
const protocol=JSON.parse(await fs.readFile(new URL('./protocol.json',import.meta.url)));
function notice(text){
  return {text,role:null,cssVisible:true,viewport:{width:1280,height:900},
    textRects:[{left:10,top:10,right:100,bottom:30}],
    hitSamples:[0.08,0.5,0.92].map(fraction=>({lineIndex:0,fraction,x:10+90*fraction,y:20,targetOwnsHit:true,top:{tag:'P'}})),ax:[]};
}
function sample(){
  const state=()=>({prompts:[],settings:{trigger:';;'},raw:{prompts:[],meta:[{key:'seeded',value:true}]},storage:{'promptdeck:last-pre-import-backup':'prior-owned'},peerGuard:{intact:true,calls:[]},ui:{documentId:'reloaded',dialog:null,notices:[],receipts:[],gestures:[],guard:{intact:true,calls:[]}}});
  const before=state(),beforeChoice=state(),afterChoice=state(),after=state();
  const identity={documentId:'owned',url:'chrome-extension://owned/manager'};
  const record={id:'narrow',managerUrl:identity.url,expectedNotice:protocol.expectedNotices.narrow,
    preDelete:{prompts:[{id:'seed'}],ui:{documentId:'old'}},earlierRecoveryText:'prior-owned',before,beforeChoice,afterChoice,after,states:[before,beforeChoice,afterChoice,after],
    deletion:{handled:true,message:protocol.deleteQuestion},deleteWrites:[{message:{type:'PROMPTS_REPLACE_ALL',prompts:[],expectedPrompts:[{id:'seed'}]},reply:{ok:true}}],
    choices:[{input:{tag:'INPUT',type:'file',accept:'application/json',multiple:false,connected:true,sameInput:true,ownerDocumentMatches:true,ownerFrameIsMain:true,ownerUrl:identity.url},multiple:false,mainBefore:identity,mainAfterChooser:structuredClone(identity),mainAfterRead:structuredClone(identity)}],
    selectedText:'{}',fileReads:[{name:'narrow.json',text:'{}',bytes:2,startedAt:1,completedAt:2}],
    errors:[],unexpectedDialogs:[],blockedRequests:[],closed:true,closeEvent:true,profileRemoved:true,finalizedAt:10,deadlineAt:20};
  afterChoice.ui.notices=[notice(record.expectedNotice)];
  afterChoice.ui.gestures=[{type:'click',trusted:true,label:'Import backup'}];
  return record;
}
let count=0;
const good=sample();good.assessment=assess(good,protocol);assert(good.assessment.passed);assert(finalize(good));count++;
for(const change of [
 r=>r.before.ui.documentId='old',r=>r.before.raw.meta=[],r=>r.deleteWrites[0].message.expectedPrompts=[],
 r=>r.before.prompts.push({id:'unremoved'}),r=>r.deleteWrites.push(r.deleteWrites[0]),r=>r.deletion.handled=false,
 r=>r.choices[0].input.ownerUrl='wrong',r=>r.choices[0].input.ownerFrameIsMain=false,
 r=>r.choices[0].mainAfterRead.documentId='drift',r=>r.choices[0].input.type='text',
 r=>r.fileReads[0].text='wrong',r=>r.fileReads.push(r.fileReads[0]),r=>r.fileReads[0].completedAt=0,
 r=>r.after.storage.recovery='changed',r=>r.after.raw.prompts.push({id:'mutation'}),
 r=>r.afterChoice.ui.receipts.push({message:{type:'SETTINGS_SAVE'}}),
 r=>r.afterChoice.ui.notices=[],r=>r.afterChoice.ui.notices.push(r.afterChoice.ui.notices[0]),
 r=>r.afterChoice.ui.gestures[0].trusted=false,r=>r.after.ui.guard.calls.push('read'),
 r=>r.errors.push('error'),r=>r.blockedRequests.push('https://external.test'),r=>r.unexpectedDialogs.push('unexpected')
]){const record=sample();change(record);assert(!assess(record,protocol).passed);count++;}
const hidden=sample();hidden.afterChoice.ui.notices[0].hitSamples[1].targetOwnsHit=false;
assert(assess(hidden,protocol).passed);assert.equal(assess(hidden,protocol).refusalVisible,false);count++;
const contrary=sample();contrary.afterChoice.ui.notices=[];contrary.afterChoice.ui.dialog={filename:'narrow.json'};
assert.equal(assess(contrary,protocol).outcome,'contrary-preview');assert(assess(contrary,protocol).passed);count++;
for(const change of [r=>r.failure='fault',r=>r.cleanupError='fault',r=>r.expired=true,r=>r.closed=false,r=>r.closeEvent=false,r=>r.profileRemoved=false,r=>r.finalizedAt=20]){
 const record=sample();record.assessment=assess(record,protocol);change(record);assert(!finalize(record));count++;
}
const desktop=sample();desktop.id='desktop';
desktop.expectedNotice=protocol.expectedNotices.desktop;
desktop.afterChoice.ui.notices=[notice(desktop.expectedNotice)];
desktop.fileReads[0].name='desktop.json';
desktop.export={text:JSON.stringify({data:{prompts:[]}}),failure:null};
desktop.priorSuccess={ui:{notices:[notice('Backup exported')]}};
assert(assess(desktop,protocol).passed);count++;
delete desktop.export;assert(!assess(desktop,protocol).passed);count++;
assert.throws(()=>JSON.parse(awaitableInvalid()));count++;
function awaitableInvalid(){return '{ invalid O107 JSON\n';}
const future=JSON.parse(await fs.readFile(new URL('./narrow.json',import.meta.url)));
assert.equal(future.schemaVersion,999);assert(future.data.prompts.length>0);count++;
console.log(JSON.stringify({kind:'offline-O107-controls',passed:count,total:count,browserLaunches:0,productExecutions:0}));
