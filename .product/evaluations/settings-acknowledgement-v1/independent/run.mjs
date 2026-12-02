import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';
import {installGuards,verifyGuards} from '../../manager-render-diagnosis-v1/observer.mjs';
const [source,revision,output,comparatorLabel='exact supplied artifact']=process.argv.slice(2);if(!output)throw Error('SOURCE REVISION OUTPUT [LABEL] required');
const bytes=await fs.readFile(new URL('./scenarios.json',import.meta.url)),spec=JSON.parse(bytes),hash=x=>createHash('sha256').update(x).digest('hex'),dist=path.resolve(source,'dist');
const html=await fs.readFile(path.join(dist,'src/options/index.html'),'utf8'),asset=html.match(/src="([^"]+\.js)"/)?.[1];
const report={source,revision,comparatorLabel,optionsSha256:hash(await fs.readFile(path.join(dist,asset.replace(/^\//,'')))),runnerSha256:hash(await fs.readFile(new URL(import.meta.url))),scenariosSha256:hash(bytes),evidenceType:'synthetic actual MV3 independent local callback boundaries with real background writes/independent reads',results:[]};const save=()=>fs.writeFile(output,JSON.stringify(report,null,2)+'\n');
for(const scenario of spec.cases){
 const g={id:scenario.id,states:[],errors:[],checks:{}},tmp=await fs.mkdtemp(path.join(os.tmpdir(),'pd074-independent-'));report.results.push(g);let context;
 try{
  context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{headless:true,executablePath:chromium.executablePath(),permissions:[],viewport:{width:1280,height:900},args:[`--disable-extensions-except=${dist}`,`--load-extension=${dist}`]});report.browser=context.browser()?.version();await installGuards(context);
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:10000}),url='chrome-extension://'+new URL(worker.url()).host+'/src/options/index.html';
  const manager=await context.newPage();manager.setDefaultTimeout(5000);manager.on('pageerror',e=>g.errors.push(String(e)));await manager.goto(url);await manager.getByLabel('PromptDeck trigger',{exact:true}).waitFor();g.guard=await verifyGuards(manager);
  const external=await context.newPage();await external.goto(url);await external.getByLabel('PromptDeck trigger',{exact:true}).waitFor();g.externalGuard=await verifyGuards(external);
  const send=m=>external.evaluate(async m=>{const r=await chrome.runtime.sendMessage(m);if(!r.ok)throw Error(r.error);return r.data},m);const initial=await send({type:'SETTINGS_GET'});await send({type:'SETTINGS_SAVE',settings:{...initial,...spec.initial,telemetryEnabled:false}});await manager.waitForFunction(()=>document.querySelector('[aria-label="PromptDeck trigger"]')?.value===';;');await manager.waitForTimeout(200);
  await manager.evaluate(({mode,submitted})=>{
   window.__ack={mode,seq:0,events:[],saves:[],reads:[],faultSeq:null,releaseRead:null,releaseSecond:null};const a=window.__ack,mark=(type,extra={})=>{const e={seq:++a.seq,at:performance.now(),type,...extra};a.events.push(e);return e.seq},native=chrome.runtime.sendMessage.bind(chrome.runtime);
   document.addEventListener('input',e=>{if(e.target.getAttribute('aria-label')==='PromptDeck trigger')mark('native-input',{value:e.target.value,data:e.data,trusted:e.isTrusted})},true);
   chrome.runtime.sendMessage=(message,...args)=>{
    const cb=typeof args.at(-1)==='function'?args.pop():null,deliver=(response)=>{if(cb){cb(response);return}return response};
    if(message.type==='SETTINGS_SAVE'){
     const index=a.saves.length+1,entry={index,message:structuredClone(message),requestSeq:mark('save-request',{index,settings:structuredClone(message.settings)})};a.saves.push(entry);
     if(index===1&&mode==='no-write-reject-explicit-recovery'){entry.noDispatch=true;const response={ok:false,error:'Owned no-write rejection'};entry.response=response;a.faultSeq=mark('fault-delivered');if(cb){setTimeout(()=>cb(response),0);return}return Promise.resolve(response)}
     const handle=(response,resolve)=>{entry.realResponse=structuredClone(response);mark('real-save-response',{index,response:structuredClone(response)});if(index===1){if(!response.ok)throw Error('Expected actual durable success before synthetic acknowledgement loss');const failed={ok:false,error:'Owned acknowledgement unavailable after actual save'};entry.deliveredResponse=failed;a.faultSeq=mark('fault-delivered');resolve(failed)}else if(index===2&&mode==='newer-edit-during-postfault-confirmation'){entry.held=true;a.releaseSecond=()=>{entry.released=true;entry.response=structuredClone(response);mark('newer-save-reply-released');resolve(response)}}else{entry.response=structuredClone(response);resolve(response)}};
     if(cb)return native(message,...args,response=>handle(response,cb));return native(message,...args).then(response=>new Promise(resolve=>handle(response,resolve)));
    }
    if(message.type==='SETTINGS_GET'&&a.faultSeq!==null){
     const entry={requestSeq:mark('postfault-read-request')};a.reads.push(entry);
     if(mode==='actual-write-unconfirmed-read-unavailable'){entry.blocked=true;const response={ok:false,error:'Owned read unavailable'};entry.response=response;mark('postfault-read-unavailable');if(cb){setTimeout(()=>cb(response),0);return}return Promise.resolve(response)}
     if(mode==='newer-edit-during-postfault-confirmation'&&a.reads.length===1){const handle=(response,resolve)=>{entry.realResponse=structuredClone(response);entry.heldSeq=mark('old-real-read-held',{response:structuredClone(response)});a.releaseRead=()=>{entry.released=true;mark('old-real-read-released');resolve(response)}};if(cb)return native(message,...args,response=>handle(response,cb));return native(message,...args).then(response=>new Promise(resolve=>handle(response,resolve)))}
    }
    if(cb)return native(message,...args,cb);return native(message,...args);
   };
  },{mode:scenario.id,submitted:spec.submitted});
  async function state(label){const ui=await manager.evaluate(()=>({value:document.querySelector('[aria-label="PromptDeck trigger"]').value,command:document.querySelector('[aria-label="Command"]')?.value,cues:[...document.querySelectorAll('code')].filter(e=>e.getClientRects().length).map(e=>e.textContent),alerts:[...document.querySelectorAll('[role="alert"]')].filter(e=>e.getClientRects().length).map(e=>e.innerText),trace:{faultSeq:__ack.faultSeq,saves:structuredClone(__ack.saves),reads:structuredClone(__ack.reads),events:structuredClone(__ack.events)},guard:{intact:__pd062Guard.intact(),calls:[...__pd062Guard.calls]}}));const s={label,ui,saved:await send({type:'SETTINGS_GET'})};g.states.push(s);await save();return s}
  const field=manager.getByLabel('PromptDeck trigger',{exact:true});const before=await state('initial');await field.fill(spec.submitted);
  if(scenario.id==='newer-edit-during-postfault-confirmation'){
   let reached=true;try{await manager.waitForFunction(()=>typeof __ack.releaseRead==='function',{},{timeout:2000})}catch{reached=false}const held=await state('postfault-real-read-held-or-unreached');
   if(!reached){g.inconclusive='No actual postfault GET reply reached the hold; no newer timing claim';g.checks.fixtureReached=false}
   else{
    await field.fill(spec.newer);await manager.waitForTimeout(100);const newer=await state('newer-input-before-old-read-release');await manager.evaluate(()=>__ack.releaseRead());await manager.waitForTimeout(120);const released=await state('old-read-released');let second=true;try{await manager.waitForFunction(()=>typeof __ack.releaseSecond==='function',{},{timeout:1500})}catch{second=false}if(second)await manager.evaluate(()=>__ack.releaseSecond());await manager.waitForTimeout(500);const final=await state('newest-settled');const read=held.ui.trace.reads[0],input=newer.ui.trace.events.find(e=>e.type==='native-input'&&e.value===spec.newer);g.checks={timingProved:read.requestSeq>held.ui.trace.faultSeq&&read.heldSeq<input?.seq&&read.realResponse?.ok===true&&read.realResponse.data.trigger===spec.submitted,realFirstWrite:held.saved.trigger===spec.submitted,noAutoWriteBeforeEdit:held.ui.trace.saves.length===1,newestRetained:newer.ui.value===spec.newer&&released.ui.value===spec.newer,noAutomaticWrites:final.ui.trace.saves.length===2,latestExact:final.ui.value===spec.newer&&final.saved.trigger===spec.newer&&final.ui.cues.includes(spec.newer+final.ui.command),resolvedAlert:final.ui.alerts.length===0};
   }
  }else{
   await manager.waitForTimeout(600);const unresolved=await state('unresolved-failure');const alert=unresolved.ui.alerts.join(' '),actionable=/edit|retry|try again|check|reload/i.test(alert),honest=!/\bnot saved\b|\bwasn.t saved\b|\bfailed to save\b/i.test(alert)&&/confirm|uncertain|check/i.test(alert);
   if(scenario.id==='no-write-reject-explicit-recovery'){
    const selectAll=(await manager.evaluate(()=>navigator.platform)).includes('Mac')?'Meta+A':'Control+A';await field.click();await manager.keyboard.press(selectAll);await manager.keyboard.type(spec.submitted);await manager.waitForTimeout(500);const final=await state('explicit-recovery');g.checks={noWrite:unresolved.saved.trigger===spec.initial.trigger&&unresolved.ui.trace.saves[0].noDispatch===true,draftRetained:unresolved.ui.value===spec.submitted,noAutoRetry:unresolved.ui.trace.saves.length===1,noSpeculativeCue:!unresolved.ui.cues.includes(spec.submitted+unresolved.ui.command),actionableAlert:actionable,explicitRecovery:final.saved.trigger===spec.submitted&&final.ui.value===spec.submitted&&final.ui.cues.includes(spec.submitted+final.ui.command)&&final.ui.trace.saves.length>1,resolvedAlert:final.ui.alerts.length===0};
   }else{
    const attempted=unresolved.ui.trace.reads.some(r=>r.blocked);if(!attempted)g.inconclusive='No actual postfault local GET attempted; unavailable-read boundary not reached';g.checks={actualWrite:unresolved.saved.trigger===spec.submitted,readBoundaryReached:attempted,draftRetained:unresolved.ui.value===spec.submitted,noSpeculativeCue:!unresolved.ui.cues.includes(spec.submitted+unresolved.ui.command),noAutoWriteRetry:unresolved.ui.trace.saves.length===1,actionableAlert:actionable,honestUncertainty:honest};
   }
  }
  g.checks.guards=g.states.every(s=>s.ui.guard.intact&&s.ui.guard.calls.length===0);g.passed=!g.inconclusive&&Object.values(g.checks).every(Boolean);
 }catch(e){g.observerFailure=String(e.stack??e)}finally{await context?.close();await fs.rm(tmp,{recursive:true,force:true});g.cleanup={browserClosed:true,ownedProfileRemoved:true};await save()}
}
report.passed=report.results.filter(g=>g.passed).length;report.total=report.results.length;await save();console.log(JSON.stringify({passed:report.passed,total:report.total,results:report.results.map(g=>({id:g.id,checks:g.checks,inconclusive:g.inconclusive,observerFailure:g.observerFailure,errors:g.errors})),cleanup:report.results.map(g=>g.cleanup)},null,2));
