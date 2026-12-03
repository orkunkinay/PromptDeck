import fs from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {assess,finalize} from './gates-v2.mjs';
import {comparison} from './comparison-v2.mjs';
const bytes=await fs.readFile(new URL('../pre-preview-backup-feedback-v1/first/raw.json.gz',import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),'d309006547c669d5c861f1f8f547efa866f77b213c2a2585ecc3febe53265845');
const actual=JSON.parse(gunzipSync(bytes));
const protocols=await Promise.all(['fixed','cross'].map(async name=>JSON.parse(await fs.readFile(new URL('./protocol-'+name+'-v2.json',import.meta.url)))));
function syntheticNotice(protocol,id,text=protocol.expectedNotices[id]) {
  const notice={text,role:'alert',cssVisible:true,
    viewport:protocol.viewports[id],textRects:[{left:10,right:300,top:10,bottom:30}],
    hitSamples:[0.08,0.5,0.92].map(fraction=>({lineIndex:0,fraction,x:10+290*fraction,y:20,targetOwnsHit:true,top:{tag:'P'}})),
    backendDOMNodeId:42,ax:[{backendDOMNodeId:42,ignored:false,role:'alert',name:''}]};
  const words=[...notice.text.matchAll(/\S+/gu)];
  notice.visibilityMethod='glyph-ranges-v2';
  notice.textNodes=[notice.text];
  notice.fragments=words.map((match,index)=>({nodeIndex:0,start:match.index,end:match.index+match[0].length,text:match[0],rectStart:index,rectCount:1}));
  notice.textRects=words.map(()=>({...notice.textRects[0]}));
  notice.hitSamples=notice.textRects.flatMap((_,lineIndex)=>[0.08,0.5,0.92].map(fraction=>({lineIndex,fraction,x:10+290*fraction,y:20,targetOwnsHit:true,top:{tag:'P'}})));
  return notice;
}
let count=0;
for(const record of actual.cases){assert.equal(assess(record,protocols[0]).passed,false);count++;}
for(const protocol of protocols){
  assert.equal(comparison(protocol.releaseKind).name,protocol.kind.includes('-fixed-')?'fixed':'cross');count++;
  for(const source of actual.cases){
    // Pure scorer simulation only: these replacements make no claim of a candidate observation.
    const make=()=>{
      const record=structuredClone(source);
      record.expectedNotice=protocol.expectedNotices[record.id];
      if(record.id==='desktop') record.choices[0].successBeforeSetFiles=syntheticNotice(protocol,record.id,'Backup exported');
      record.afterChoice.ui.notices=[syntheticNotice(protocol,record.id)];
      record.screenshot={sha256:'0'.repeat(64),...protocol.viewports[record.id]};
      return record;
    };
    const good=make();good.assessment=assess(good,protocol);assert(good.assessment.passed);assert(finalize(good));count++;
    for(const mutate of [
      r=>r.afterChoice.ui.notices[0].text+=' changed',
      r=>r.afterChoice.ui.notices[0].role='status',
      r=>r.afterChoice.ui.notices.push(structuredClone(r.afterChoice.ui.notices[0])),
      r=>r.afterChoice.ui.notices[0].ax[0].backendDOMNodeId=99,
      r=>r.afterChoice.ui.notices[0].ax[0].ignored=true,
      r=>r.afterChoice.ui.notices[0].ax[0].role='paragraph',
      r=>r.afterChoice.ui.notices[0].backendDOMNodeId=null,
      r=>r.afterChoice.ui.notices[0].textRects[0].right=2000,
      ...[0,1,2].map(index=>r=>r.afterChoice.ui.notices[0].hitSamples[index].targetOwnsHit=false),
      r=>r.afterChoice.ui.notices.push({...syntheticNotice(protocol,r.id),text:'Backup exported'}),
      r=>r.afterChoice.ui.dialog={filename:r.id+'.json'},
      r=>r.after.storage.unexpected='write',
      r=>r.afterChoice.ui.receipts.push({message:{type:'SETTINGS_SAVE'}}),
      r=>r.screenshot.width=1,
      r=>r.choices[0].input.ownerFrameIsMain=false
    ]){
      const record=make();mutate(record);assert(!assess(record,protocol).passed);count++;
    }
    if(source.id==='desktop'){
      const record=make();delete record.choices[0].successBeforeSetFiles;assert(!assess(record,protocol).passed);count++;
    }
  }
}
assert.throws(()=>comparison('One calibrated O108 fixed glyph visibility sequence '));count++;
console.log(JSON.stringify({kind:'pure-O108-scorer-controls',passed:count,total:count,browserLaunches:0,productExecutions:0,syntheticCandidateFields:true,sourceRawSha256:createHash('sha256').update(bytes).digest('hex')}));
