import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {assess,finalize,safetyKey,simulationProven} from './gates.mjs';
const protocol=JSON.parse(await fs.readFile(new URL('./protocol.json',import.meta.url)));
const text=await fs.readFile(new URL('../'+protocol.fixture,import.meta.url),'utf8');
const earlier=await fs.readFile(new URL('../'+protocol.recovery,import.meta.url),'utf8');
const backup=JSON.parse(text),settings=backup.data.settings;
const current={...settings,trigger:protocol.currentTrigger};
const prompt=JSON.parse(earlier).data.prompts[0];
function state(settings=current){return {prompts:[structuredClone(prompt)],settings:structuredClone(settings),raw:{version:2,stores:['meta','prompts'],meta:[{key:'seeded',value:true}],prompts:[structuredClone(prompt)]},storage:{'promptdeck.settings':structuredClone(settings),[safetyKey]:earlier},peerGuard:{intact:true,calls:[]},ui:{documentId:'owned',trigger:settings.trigger,editor:{title:prompt.title,body:prompt.body},text:'Manager',dialog:null,gestures:[],receipts:[],guard:{intact:true,calls:[]},lossNotices:[]}};}
function trace(){return {expected:{type:'SETTINGS_SAVE',settings},calibration:{getterReads:1,descriptorRestored:true},attempts:[{message:{type:'SETTINGS_SAVE',settings},attemptedAt:10,nativeLastError:null,nativeReply:{ok:true,data:settings},nativeAcknowledgedAt:11,durableReadAt:12,storageAfterNativeAck:{'promptdeck.settings':settings,[safetyKey]:earlier}}],nativeForwards:1,blockedRepeats:[],injections:[{kind:'transient-lastError-after-native-success',message:protocol.transientMessage,responseWasUndefined:true,getterReads:1,descriptorRestored:true,injectedAt:13,callbackReturnedAt:14}],fault:null};}
function sample(){
 const before=state(),confirmedPreview=state(),afterLoss=state(settings),readback=state(settings),reloaded=state(settings);
 confirmedPreview.ui.dialog={filename:protocol.fixture,prompts:0,settings:'Included',restoreButtons:1};
 afterLoss.ui.gestures=[{type:'click',trusted:true,label:'Restore settings'}];
 afterLoss.ui.receipts=[{message:{type:'SETTINGS_SAVE',settings},reply:{ok:true,data:settings}}];
 afterLoss.ui.dialog={restoreEnabled:true,busy:false};
 afterLoss.ui.lossNotices=[{
   text:protocol.expectedNotice.text,role:protocol.expectedNotice.role,cssVisible:true,
   viewport:{width:1280,height:900},textRects:[{left:10,top:10,right:100,bottom:30}],
   hitSamples:[0.08,0.5,0.92].map(fraction=>({lineIndex:0,fraction,x:10+90*fraction,y:20,targetOwnsHit:true,top:{tag:'P'}}))
 }];
 reloaded.ui.documentId='new-owned';
 const transport=trace();
 return {id:'populated',before,confirmedPreview,afterLoss,readback,reloaded,transport,transportAfterRead:structuredClone(transport),states:[before,confirmedPreview,afterLoss,readback,reloaded],restoreStartedAt:9,injectedObservedAt:20,retryObservedUntil:20+protocol.retryWindowMs,fileReads:[0,1].map(()=>({name:protocol.fixture,bytes:432,text})),fixtureText:text,errors:[],unexpectedDialogs:[],blockedRequests:[],closed:true,closeEvent:true,profileRemoved:true,finalizedAt:1000,deadlineAt:2000};
}
let n=0;const good=sample();good.assessment=assess(good,protocol,backup,earlier);assert(good.assessment.passed);assert(finalize(good));n++;
for(const mutate of [
 r=>r.transport.attempts.push(r.transport.attempts[0]),r=>r.transport.blockedRepeats.push({kind:'observer-blocked-repeat'}),
 r=>r.transport.nativeForwards=2,r=>r.transport.attempts[0].nativeReply.ok=false,r=>r.transport.attempts[0].nativeLastError='Real native error',
 r=>r.transport.attempts[0].storageAfterNativeAck['promptdeck.settings']={...settings,trigger:'wrong'},
 r=>r.transport.attempts[0].storageAfterNativeAck[safetyKey]='mutated',r=>r.transport.injections[0].message='Not a transient error',
 r=>r.transport.injections[0].getterReads=0,r=>r.transport.injections[0].getterReads=2,r=>r.transport.injections[0].descriptorRestored=false,
 r=>r.transport.injections.push(r.transport.injections[0]),r=>r.transport.injections[0].injectedAt=10,r=>r.transport.fault='unsupported simulation',
 r=>r.afterLoss.ui.receipts[0].reply.ok=false,r=>r.afterLoss.ui.receipts.push(r.afterLoss.ui.receipts[0]),
 r=>r.afterLoss.raw.prompts[0].versions[0].content='damaged',r=>r.readback.storage[safetyKey]='different recovery',
 r=>r.afterLoss.ui.lossNotices[0].cssVisible=false,r=>r.afterLoss.ui.lossNotices[0].textRects[0].right=2000,r=>r.afterLoss.ui.lossNotices[0].hitSamples=[],
 r=>r.afterLoss.ui.lossNotices.push(structuredClone(r.afterLoss.ui.lossNotices[0])),
 r=>r.afterLoss.ui.lossNotices[0].role='status',
 ...[0,1,2].map(index=>r=>r.afterLoss.ui.lossNotices[0].hitSamples[index].targetOwnsHit=false),
 r=>r.afterLoss.ui.lossNotices[0].hitSamples[1].x+=1,
 r=>r.afterLoss.ui.lossNotices[0].text='Settings restored.',r=>r.afterLoss.ui.dialog.busy=true,r=>r.afterLoss.ui.dialog.restoreEnabled=false,
 r=>r.retryObservedUntil=r.injectedObservedAt+49,r=>r.transportAfterRead.attempts.push(r.transportAfterRead.attempts[0]),
 r=>r.reloaded.ui.receipts.push(r.afterLoss.ui.receipts[0]),r=>r.reloaded.ui.documentId='owned',r=>r.fileReads[0].text+=' ',
 r=>r.afterLoss.ui.gestures[0].trusted=false,r=>r.errors.push('pageerror')
]){const record=sample();mutate(record);assert(!assess(record,protocol,backup,earlier).passed);n++;}
const closedModal=sample();closedModal.afterLoss.ui.dialog=null;assert(assess(closedModal,protocol,backup,earlier).passed);n++;
for(const mutate of [r=>r.failure='fault',r=>r.cleanupError='fault',r=>r.expired=true,r=>r.closed=false,r=>r.closeEvent=false,r=>r.profileRemoved=false,r=>r.finalizedAt=r.deadlineAt]){const record=sample();record.assessment=assess(record,protocol,backup,earlier);mutate(record);assert(!finalize(record));n++;}
console.log(JSON.stringify({kind:'offline-lost-ack-settings-scorer-controls',passed:n,total:n,browserLaunches:0,productExecutions:0}));
