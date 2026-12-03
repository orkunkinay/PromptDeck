import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {noticeVisible} from './visibility.mjs';
import {freezePath} from './preflight.mjs';
const protocol=JSON.parse(await fs.readFile(new URL('./protocol.json',import.meta.url)));
const bytes=await fs.readFile(protocol.visibilityMethod.neutralRaw);
assert.equal(createHash('sha256').update(bytes).digest('hex'),protocol.visibilityMethod.neutralRawSha256);
const raw=JSON.parse(bytes);
let passed=0;
for(const sample of raw.samples){
  const notice={
    cssVisible:true,viewport:raw.widerViewport,textRects:sample.lines,
    hitSamples:sample.points.map((point,index)=>({
      ...point,lineIndex:Math.floor(index/3),fraction:[0.08,0.5,0.92][index%3],
      top:point.owner?{id:point.owner}:null
    }))
  };
  assert.equal(noticeVisible(notice),sample.id==='free',sample.id);
  passed++;
}
assert.equal(freezePath('One calibrated O106 post-commit loss visibility sequence'),'./freeze-v2.json');passed++;
for(const kind of [undefined,'One O106 post-commit loss sequence','One calibrated O106 post-commit loss visibility sequence ']){
  assert.equal(freezePath(kind),'./freeze.json');passed++;
}
console.log(JSON.stringify({kind:'offline-visibility-and-release-controls',passed,total:passed,neutralRawSha256:protocol.visibilityMethod.neutralRawSha256,browserLaunches:0,productExecutions:0}));
