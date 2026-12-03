import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {assess} from './gates.mjs';
const dir=process.argv[2]; if(!dir)throw Error('GENERATED_DIRECTORY required; offline only');
const protocol=JSON.parse(await fs.readFile(dir+'/protocol.json'));
const {navigationFixtures}=await import(dir+'/fixtures.mjs');
const fixtures=navigationFixtures(protocol).map((p,i)=>({...p,updatedAt:new Date(Date.UTC(2026,0,1,0,i)).toISOString()}));
assert.equal(fixtures.length,8); assert.equal(new Set(fixtures.map(p=>p.id)).size,8);assert.equal(new Set(fixtures.map(p=>p.command)).size,8);assert.equal(new Set(fixtures.map(p=>p.title)).size,8);
assert(fixtures.every(p=>p.versions.length===1&&p.versions[0].content===p.body&&p.versions[0].promptId===p.id&&p.title.length<=30));
assert.equal(protocol.configuredTrigger,'<>');assert.equal(protocol.pending.maxRequests,4096);assert.equal(protocol.pending.maxDurationMs,2000);
const rows=[...fixtures].reverse().slice(0,6).map(p=>({title:p.title,command:p.command}));
function sample(id){
 const complete={label:'read-complete',rows:structuredClone(rows),text:'PromptDeck',guidance:'Type “<>” in an editor.',statusIdentity:{exists:true,same:true,text:'6 recent prompts available.',rect:{width:1,height:1}},ax:[{name:'6 recent prompts available.'}],geometry:{viewportWidth:320,scrollWidth:320,clientWidth:320},manager:{disabled:false,centerHit:true,rect:{x:270,y:10,width:34,height:34}},settingsProbe:{reads:['promptdeck.settings'],writes:[],messages:[],forwarded:1,delivered:1,held:false},runtime:[],native:{reads:[{store:'prompts',terminal:{count:8},transaction:1}],transactions:[{id:1,complete:{trusted:true}}]}};
 const r={id,states:[complete],fixtureGatesComplete:true,exactSetupIdentityVerified:true,durableUnchanged:true,guardsIntact:true,errors:[],dialogs:[],blockedRequests:[],managerRecovered:true};
 if(id==='bounded-native-pending'){const p=structuredClone(complete);p.label='pending';p.rows=[];p.statusIdentity.text='Loading recent prompts…';p.statusIdentity.rect={width:200,height:20};p.ax=[{name:'Loading recent prompts…'}];r.states.unshift(p);r.pendingGateProved=true;r.blockerAfter={stopReason:'observer-release',completeAt:1};}
 if(id==='settings-failed-list-success'){complete.guidance='Open the manager to check your trigger.';complete.settingsProbe.forwarded=0;complete.settingsProbe.delivered=0;complete.settingsProbe.controlledFailure={name:'Error',message:'Independent popup settings read failed',boundary:'popup-settings-transport'};}
 if(id==='settings-held-list-success'){const p=structuredClone(complete);p.label='settings-pending';p.guidance='Use your saved trigger in an editor.';Object.assign(p.settingsProbe,{ready:true,held:true,forwarded:1,delivered:0,reply:{'promptdeck.settings':{trigger:'<>'}}});r.states.unshift(p);}
 return r;
}
let count=0;for(const id of protocol.cases){assert(assess(sample(id),fixtures,protocol).passed,id);count++;}
const negatives=[r=>r.states.at(-1).rows.reverse(),r=>r.states.at(-1).rows.push({...rows[0]}),r=>r.states.at(-1).statusIdentity.same=false,r=>r.states.at(-1).statusIdentity.rect.width=200,r=>r.states.at(-1).ax=[],r=>r.states[0].manager.centerHit=false,r=>r.states[0].geometry.scrollWidth=321,r=>r.errors.push('unhandled'),r=>r.durableUnchanged=false,r=>r.states.at(-1).text='Couldn’t load recent prompts.',r=>r.pendingGateProved=false,r=>r.blockerAfter.stopReason='time-cap',r=>r.states[0].guidance='Use your saved trigger in an editor.',r=>r.states[0].rows=rows,r=>r.states[0].statusIdentity.text='No saved prompts yet.',r=>r.states.at(-1).settingsProbe.writes.push({}),r=>r.states.at(-1).runtime.push({message:{type:'SETTINGS_SAVE'}}),r=>r.states.at(-1).native.reads=[]];
for(const mutate of negatives){const r=sample('bounded-native-pending');mutate(r);assert(!assess(r,fixtures,protocol).passed);count++;}
for(const [id,mutate]of [['settings-failed-list-success',r=>r.managerRecovered=false],['settings-failed-list-success',r=>r.states[0].guidance='Type “;;” in an editor.'],['settings-held-list-success',r=>r.states[0].settingsProbe.reply['promptdeck.settings'].trigger=';;'],['settings-held-list-success',r=>r.states.at(-1).settingsProbe.delivered=2]]){const r=sample(id);mutate(r);assert(!assess(r,fixtures,protocol).passed);count++;}
console.log(JSON.stringify({kind:'offline-O92-independent-synthetic-scorer-checks',passed:count,total:count,fixtureRecords:8,fixtureChecks:true,browserLaunches:0}));
