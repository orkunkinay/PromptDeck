import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const revision='5287e73ef22bda1ae7b5128861cb4a08930fe86d';
const base='.product/evaluations/settings-only-backup-restore-v1/';
const sha=value=>createHash('sha256').update(value).digest('hex');
const pins={
  'run.mjs':'4dfbc8e5b60dedd73527fc4af35029591aa46720fcef2bd6102dcc5ef29d9606',
  'preflight.mjs':'812b89e87f8456cc5dea503725ca6b698c9fcfa64b7e7127c52ee817f3dafbdb'
};
const files={};
for(const [name,hash]of Object.entries(pins)){const bytes=execFileSync('git',['show',revision+':'+base+name]);assert.equal(sha(bytes),hash);files[name]=bytes.toString();}
function replace(name,old,value){assert.equal(files[name].split(old).length,2,'One exact transformation '+old.slice(0,70));files[name]=files[name].replace(old,value);}
for(const name of Object.keys(files)){
  files[name]=files[name].replaceAll('"../popup-library-readiness-discovery-v1/','"../../popup-library-readiness-discovery-v1/').replaceAll('"../dirty-saved-new-discovery-v1/','"../../dirty-saved-new-discovery-v1/');
}
replace('preflight.mjs',base+'run.mjs',base+'transport/run.mjs');
replace('preflight.mjs','if (sha(proofBytes) !== supplied.candidateVerificationSha256) throw Error("Exact candidate verification receipt required");','if (sha(proofBytes) !== supplied.candidateVerificationSha256 || freeze.fileHashes[supplied.candidateVerificationPath] !== supplied.candidateVerificationSha256) throw Error("Exact frozen candidate verification receipt required");');
replace('preflight.mjs','"src/background/index.ts"','"src/background/index.ts", "src/shared/runtime/sendMessage.ts"');
files['run.mjs']=files['run.mjs'].replaceAll('new URL("./" + protocol.','new URL("../" + protocol.');
replace('run.mjs','import fs from "node:fs/promises";','import fs from "node:fs/promises";\nimport {installLostAckObserver} from "./loss-observer.mjs";');
const start=files['run.mjs'].indexOf('      await manager.getByRole("button", { name: "Restore settings", exact: true }).click();');
const end=files['run.mjs'].indexOf('      await manager.reload();',start);
assert(start>0&&end>start);
replace('run.mjs',files['run.mjs'].slice(start,end),`      record.lossCalibration=await manager.evaluate(installLostAckObserver,{settings:backup.data.settings,transientMessage:protocol.transientMessage});
      await manager.evaluate(()=>{window.restoreTransport.armed=true;});
      record.restoreStartedAt=Date.now();
      await manager.getByRole('button',{name:'Restore settings',exact:true}).click();
      await manager.waitForFunction(()=>window.restoreTransport.injections[0]?.callbackReturnedAt&&window.restoreTransport.injections[0].getterReads===1&&!window.restoreTransport.fault);
      record.injectedObservedAt=Date.now();
      await manager.waitForTimeout(protocol.retryWindowMs);
      await settle(manager);
      record.retryObservedUntil=Date.now();
      record.afterLoss=await snapshot('afterLoss');
      record.transport=await manager.evaluate(()=>window.restoreTransport.snapshot());
      record.readback=await snapshot('deliberateReadback');
      record.transportAfterRead=await manager.evaluate(()=>window.restoreTransport.snapshot());
      await save();
`);
replace('run.mjs','report.cases.length === 2','report.cases.length === protocol.cases.length');
replace('run.mjs','      triggerVisible,','      triggerVisible,\n      lossNotices,');
replace('run.mjs','        restoreButtons: buttons.filter((b) => b.textContent.trim() === "Restore settings").length,',`        restoreButtons: buttons.filter((b) => b.textContent.trim() === "Restore settings").length,
        restoreEnabled: buttons.some(b=>b.textContent.trim()==='Restore settings'&&!b.disabled),
        busy: dialog.getAttribute('aria-busy')==='true'||buttons.some(b=>/^(Importing|Restoring)(…|\\.\\.\\.)?$/.test(b.textContent.trim())),`);
replace('run.mjs','    const value = (label2) =>',`    const lossNotices=[...document.querySelectorAll('p,[role="alert"],[role="status"]')]
      .filter(el=>/could not be confirmed|unconfirmed|not confirmed/i.test(el.textContent.trim()))
      .map(el=>{
        const text=el.textContent.trim(),rect=el.getBoundingClientRect(),style=getComputedStyle(el);
        const range=document.createRange();range.selectNodeContents(el);
        const textRects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0).map(r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom}));range.detach();
        const clipping=[{left:0,top:0,right:innerWidth,bottom:innerHeight,clipX:true,clipY:true}];
        for(let ancestor=el;ancestor;ancestor=ancestor.parentElement){const s=getComputedStyle(ancestor),clipX=/(auto|scroll|hidden|clip)/.test(s.overflowX),clipY=/(auto|scroll|hidden|clip)/.test(s.overflowY);if(clipX||clipY){const b=ancestor.getBoundingClientRect();clipping.push({left:b.left+ancestor.clientLeft,top:b.top+ancestor.clientTop,right:b.left+ancestor.clientLeft+ancestor.clientWidth,bottom:b.top+ancestor.clientTop+ancestor.clientHeight,clipX,clipY});}}
        const visible=rect.width>0&&rect.height>0&&style.visibility!=='hidden'&&style.display!=='none'&&textRects.length>0&&textRects.every(r=>clipping.every(c=>(!c.clipX||(r.left>=c.left-1&&r.right<=c.right+1))&&(!c.clipY||(r.top>=c.top-1&&r.bottom<=c.bottom+1))));
        return {text,visible,role:el.getAttribute('role'),textRects,clipping};
      });
    const value = (label2) =>`);
const generatedHashes={};
for(const [name,bytes]of Object.entries(files)){await fs.writeFile(new URL('./'+name,import.meta.url),bytes);generatedHashes[name]=sha(bytes);}
const manifest={kind:'offline-only-O106-lost-ack-observer-generation',originalPositiveRevision:revision,inputHashes:pins,generatedHashes,browserLaunches:0,productExecutions:0,transformations:['one populated profile via local protocol','same exact chooser/settings review and storage methods','prove native success then inject once; block and record repeats','fixed retry window then separate read/reload','visible unconfirmed notice and settled review capture','pin runtime helper source and separate supervisor runner']};
await fs.writeFile(new URL('./generation.json',import.meta.url),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify(manifest));
