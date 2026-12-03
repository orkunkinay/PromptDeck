import fs from 'node:fs';
import assert from 'node:assert/strict';
import {assess,expectedStored,exactRaw} from './gates.mjs';
const f=JSON.parse(fs.readFileSync(new URL('./fixture.json',import.meta.url)));
assert.equal(f.cases.length,3);assert.equal(f.backup.data.prompts.length,2);assert.equal(f.limit,30);assert.equal(f.limits.overallMs,90000);assert.equal(f.limits.rawBytes,2097152);
const [long,short]=f.backup.data.prompts;const clone=x=>structuredClone(x);
function state(prompts){return{publicPrompts:clone(prompts),settings:f.settings,store:{prompts:prompts.map(expectedStored),preferences:{'promptdeck.settings':f.settings},meta:[{key:'seeded',value:true}]},ui:{title:long.title,gestures:[{type:'input',trusted:true,label:'INPUT'}],receipts:[]}};}
const saved={...long,description:f.metadataDescription,updatedAt:'2026-12-03T03:00:00.000Z'};
const d={imported:state([long,short]),selected:state([long,short]),saved:state([saved,short]),reloaded:state([saved,short]),exported:{backup:{data:{prompts:[saved,short],settings:f.settings}}},saveReceipts:[{message:{prompt:{...saved},expectedPrompt:long,minorEdit:true},reply:{ok:true}}]};
let n=0;assert(assess(f.cases[0],d,f).passed);n++;
for(const alter of [
 x=>x.saved.publicPrompts[0].title=x.saved.publicPrompts[0].title.slice(0,30),
 x=>x.reloaded.publicPrompts[0].title='wrong',
 x=>x.exported.backup.data.prompts[0].title='wrong',
 x=>x.saved.publicPrompts[0].versions[0].content='wrong',
 x=>x.saved.store.prompts[0].commandTokens=['/wrong'],
 x=>delete x.saved.store.prompts[0].commandTokens,
 x=>x.saved.store.prompts[0].unknown=true,
 x=>x.saveReceipts[0].message.expectedPrompt={...long,title:'stale'},
 x=>x.saveReceipts[0].message.minorEdit=false,
 x=>x.saved.ui.gestures.push({type:'input',label:'Prompt title',trusted:true}),
 x=>x.reloaded.settings={...f.settings,theme:'dark'}
]){const x=clone(d);alter(x);assert(!assess(f.cases[0],x,f).passed);n++;}
const truncated=clone(d);for(const s of [truncated.imported,truncated.selected,truncated.saved,truncated.reloaded]){s.publicPrompts[0].title=long.title.slice(0,30);s.store.prompts[0].title=long.title.slice(0,30);}truncated.saveReceipts[0].message.expectedPrompt.title=long.title.slice(0,30);truncated.saveReceipts[0].message.prompt.title=long.title.slice(0,30);truncated.exported.backup.data.prompts[0].title=long.title.slice(0,30);const negative=assess(f.cases[0],truncated,f);assert(!negative.passed);assert(negative.checks.actualGuardedMinorSave&&negative.checks.metadataAndHistory&&negative.checks.baselineStillSaved);n++;
for(const id of f.cases.slice(1)){
 const submitted={...long,title:id===f.cases[1]?f.newTitle:f.renamedTitle};const result={...submitted,title:submitted.title.slice(0,30),updatedAt:'2026-12-03T03:00:00.000Z'};const before=state(id===f.cases[1]?[short]:[long,short]);const after=state([result,short]);const request={message:{type:'PROMPTS_SAVE',prompt:submitted,minorEdit:true,expectedPrompt:id===f.cases[1]?null:long},reply:{ok:true}};after.ui.receipts=[request];const x={before,after,submitted,reply:id===f.cases[1]?{prompt:result,refreshNeeded:false}:result};assert(assess(id,x,f).passed);n++;const bad=clone(x);bad.after.publicPrompts[0].title=submitted.title;assert(!assess(id,bad,f).passed);n++;const stale=clone(x);stale.after.ui.receipts[0].message.expectedPrompt={...long,title:'wrong'};assert(!assess(id,stale,f).passed);n++;
}
assert(!exactRaw([{...expectedStored(long),unexpected:true}],[long]));n++;
console.log(JSON.stringify({kind:'pure-independent-O94-scorer-controls',passed:n,total:n,browserLaunches:0,fixtureRecords:2,cases:3,baselineTruncationContinues:true}));
