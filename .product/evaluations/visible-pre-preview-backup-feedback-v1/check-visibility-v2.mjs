import assert from 'node:assert/strict';
import {sampleNotice,noticeVisible} from './visibility-v2.mjs';
import {noticeVisible as oldVisible} from '../settings-only-backup-restore-v1/transport/visibility.mjs';
import {comparison} from './comparison-v2.mjs';
function fixture({clip=70,covered=false}={}) {
  const node={nodeValue:'ALPHA \nBETA'};
  const rect=(left,right,top)=>({left,right,top,bottom:top+20,width:right-left,height:20});
  const first=rect(20,68,10),space=rect(68,78,10),second=rect(20,58,40);
  let seen=false;
  const offsets=[];
  const document={
    defaultView:{innerWidth:390,innerHeight:844,getComputedStyle:()=>({display:'inline',visibility:'visible',opacity:'1'})},
    createTreeWalker:()=>({nextNode:()=>{if(seen)return null;seen=true;return node;}}),
    createRange:()=>{
      let start,end,whole=false;
      return {selectNodeContents:()=>{whole=true;},setStart:(actual,value)=>{assert.equal(actual,node);start=value;},
        setEnd:(actual,value)=>{assert.equal(actual,node);end=value;},detach:()=>{},
        getClientRects:()=>{if(whole)return [first,space,second];offsets.push([start,end]);
          if(start===0&&end===5)return [first];if(start===7&&end===11)return [second];throw Error('Wrong text offsets');}};
    },
    elementFromPoint:x=>!covered&&x<=clip?element:{tagName:'DIV',id:'cover',getAttribute:()=>null}
  };
  const element={ownerDocument:document,isConnected:true,parentElement:null,textContent:node.nodeValue,
    getAttribute:()=> 'alert',contains:()=>false,tagName:'SPAN',id:'owned'};
  return {sample:sampleNotice(element),offsets};
}
let count=0;
const good=fixture();assert(noticeVisible(good.sample));assert.deepEqual(good.offsets,[[0,5],[7,11]]);count++;
// Old whole-content ranges include a trailing-space-only fragment whose final hit is clipped.
const old={...good.sample,textRects:good.sample.allTextRects};
old.hitSamples=old.textRects.flatMap((line,lineIndex)=>[.08,.5,.92].map(fraction=>{
 const x=line.left+(line.right-line.left)*fraction;
 return {lineIndex,fraction,x,y:(line.top+line.bottom)/2,targetOwnsHit:x<=70,top:{tag:'SPAN'}};
}));
assert.equal(oldVisible(old),false);count++;
assert.equal(noticeVisible(fixture({clip:60}).sample),false);count++;
assert.equal(noticeVisible(fixture({covered:true}).sample),false);count++;
for(const mutate of [
 n=>n.fragments.pop(),n=>n.fragments[0].text='wrong',n=>n.fragments[0].start=1,
 n=>n.fragments[0].rectCount=0,n=>n.textNodes[0]+=' hidden word',
 n=>n.textRects[0].right=500,n=>n.hitSamples[1].targetOwnsHit=false,
 n=>n.hitSamples.pop(),n=>n.cssVisible=false,n=>n.visibilityMethod='old'
]){const notice=structuredClone(good.sample);mutate(notice);assert.equal(noticeVisible(notice),false);count++;}
assert.equal(comparison('One calibrated O108 fixed glyph visibility sequence').freeze,'./freeze-fixed-v2.json');count++;
assert.equal(comparison('One calibrated O108 cross glyph visibility sequence').freeze,'./freeze-cross-v2.json');count++;
assert.throws(()=>comparison('One O108 fixed pre-preview feedback sequence'));count++;
console.log(JSON.stringify({kind:'offline-O108-glyph-range-visibility-controls',passed:count,total:count,browserLaunches:0,productExecutions:0,geometryIsSynthetic:true}));
