import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [distArg,revision,output]=process.argv.slice(2);
if(!output)throw Error('Usage: run.mjs DIST REVISION OUTPUT_JSON');
const dist=resolve(distArg),here=dirname(fileURLToPath(import.meta.url)),source=await readFile(resolve(dist,'content/index.js'),'utf8');
const scenarioBytes=await readFile(resolve(here,'scenarios.json')),scenarios=JSON.parse(scenarioBytes),results=[];
const directory=await mkdtemp(resolve(tmpdir(),'pd-load-status-'));
const server=createServer((_request,response)=>{response.setHeader('Content-Type','text/html');response.end('<!doctype html><title>Fixed library status host</title><label>Host draft<textarea id="draft" aria-label="Host draft"></textarea></label><button id="next">After host</button><input id="password" type="password" aria-label="Protected credential">');});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
let context;
try{
 context=await chromium.launchPersistentContext(resolve(directory,'profile'),{headless:true,executablePath:chromium.executablePath(),permissions:[],viewport:{width:640,height:600}});
 for(const scenario of scenarios){
  const page=await context.newPage();page.setDefaultTimeout(5000);const errors=[];page.on('pageerror',error=>errors.push(String(error)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(mode=>{
   const date='2026-01-01T00:00:00.000Z';
   window.fixture={id:'fixed-birch',command:'/birch',title:'Birch fixed review',aliases:[],tags:[],description:'',body:'BIRCH-EXACT',defaultVersionId:'v1',versions:[{id:'v1',promptId:'fixed-birch',label:'Original',content:'BIRCH-EXACT',createdAt:date,isDefault:true}],variables:{},variants:[],createdAt:date,updatedAt:date,usageCount:0};
   window.settings={schemaVersion:1,theme:'light',trigger:';;',insertionMode:mode,disabledHosts:[],favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false};
   window.messages=[];window.held=[];window.storageListeners=[];window.clipboardCalls=[];window.replyReceipts=[];
   window.rawError='RAW-ERROR-CANARY /private/transport/token SECRET-TRANSPORT-CANARY';
   window.ownedClipboard={writeText:async text=>{window.clipboardCalls.push({method:'writeText',text});throw Error('Owned clipboard denial');}};
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:window.ownedClipboard});
   const native=document.execCommand.bind(document);
   window.ownedExec=(command,...args)=>{if(['copy','cut'].includes(command.toLowerCase())){window.clipboardCalls.push({method:'execCommand',command});return false;}return native(command,...args);};document.execCommand=window.ownedExec;
   window.chrome={runtime:{lastError:undefined,onMessage:{addListener(){},removeListener(){}},sendMessage(message,callback){window.messages.push(structuredClone(message));if(message.type==='PROMPTS_LIST')window.held.push(callback);else if(message.type==='SETTINGS_GET')callback({ok:true,data:structuredClone(window.settings)});else callback({ok:true});}},storage:{onChanged:{addListener(listener){window.storageListeners.push(listener)},removeListener(){}}}};
   window.typeDraft=()=>{const field=document.getElementById('draft');field.focus();field.value='HOST-PRIVATE-CANARY\n;;birch\nAFTER';const caret=field.value.indexOf('\nAFTER');field.setSelectionRange(caret,caret);field.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:';;birch'}));};
   window.replyList=kind=>{const callback=window.held.shift();if(!callback)throw Error('No pending actual list request');const response=kind==='failure'?{ok:false,error:window.rawError}:{ok:true,data:kind==='empty'?[]:[window.fixture]};window.replyReceipts.push({kind,response:structuredClone(response)});callback(response);};
   window.refresh=()=>window.storageListeners.forEach(listener=>listener({'promptdeck.state':{oldValue:{},newValue:{}}},'local'));
  },scenario.mode);
  const guardPreflight=await page.evaluate(async()=>{if(navigator.clipboard!==window.ownedClipboard||document.execCommand!==window.ownedExec)throw Error('Owned guard identity missing');let rejected=false;try{await navigator.clipboard.writeText('PREFLIGHT-ONLY');}catch{rejected=true;}const copied=document.execCommand('copy'),calls=window.clipboardCalls;window.clipboardCalls=[];return{rejected,copied,calls};});
  if(!guardPreflight.rejected||guardPreflight.copied!==false||guardPreflight.calls.length!==2)throw Error('Owned clipboard guard preflight failed');
  await page.addScriptTag({content:source});await page.waitForFunction(()=>window.held.length===1);
  await page.evaluate(()=>window.typeDraft());
  const observations=[],checks={};
  async function settle(){await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));}
  async function snapshot(label){
   await settle();
   const dom=await page.evaluate(()=>{const field=document.getElementById('draft'),shadow=document.querySelector('#promptdeck-root').shadowRoot,root=shadow.querySelector('.pd-root');const visible=element=>element.getClientRects().length>0&&getComputedStyle(element).visibility!=='hidden';const text=selector=>{const element=shadow.querySelector(selector);return{text:element.textContent,hidden:element.hidden,visible:visible(element)};};return{host:{value:field.value,focus:document.activeElement.id,selection:[field.selectionStart,field.selectionEnd,field.selectionDirection]},rootHidden:root.hidden,paletteText:visible(root)?root.innerText:'',title:text('.pd-title'),hint:text('.pd-hint'),count:text('.pd-count'),actions:[...shadow.querySelectorAll('.pd-ask button')].map(e=>({name:e.getAttribute('aria-label'),visible:visible(e)})),pending:window.held.length,messages:structuredClone(window.messages),replyReceipts:structuredClone(window.replyReceipts),clipboardCalls:structuredClone(window.clipboardCalls),password:document.getElementById('password').value};});
   const cdp=await context.newCDPSession(page);const ax=await cdp.send('Accessibility.getFullAXTree');await cdp.detach();
   const paletteRoot=ax.nodes.find(n=>!n.ignored&&n.role?.value==='dialog'&&n.name?.value==='PromptDeck autocomplete'),ids=new Set();
   const collect=id=>{if(ids.has(id))return;ids.add(id);const node=ax.nodes.find(n=>n.nodeId===id);node?.childIds?.forEach(collect);};if(paletteRoot)collect(paletteRoot.nodeId);
   const paletteAX=ax.nodes.filter(n=>ids.has(n.nodeId)&&!n.ignored).map(n=>({role:n.role?.value,name:n.name?.value}));
   const record={label,dom,ax,paletteAX};observations.push(record);return record;
  }
  const noSideEffects=state=>state.dom.messages.filter(m=>m.type==='PROMPTS_RECORD_USAGE').length===0&&state.dom.clipboardCalls.length===0;
  const statusSafe=state=>!['RAW-ERROR-CANARY','SECRET-TRANSPORT-CANARY','HOST-PRIVATE-CANARY','CREDENTIAL-PRIVATE-CANARY'].some(canary=>state.dom.paletteText.includes(canary)||state.paletteAX.some(node=>node.name?.includes(canary)));
  const countAbsent=state=>!state.dom.count.visible||state.dom.count.text.trim()==='';
  const statusExposed=state=>state.paletteAX.some(node=>node.name?.includes(state.dom.title.text));
  const waiting=state=>/load|wait|fetch|reading/i.test(state.dom.title.text)&&!/no matching|no results/i.test(state.dom.title.text)&&!(/insert|copy|choose/i.test(state.dom.hint.visible?state.dom.hint.text:''))&&countAbsent(state)&&!state.dom.actions.some(a=>a.visible)&&statusSafe(state)&&statusExposed(state);
  const ready=state=>!state.dom.rootHidden&&state.dom.title.visible&&state.dom.title.text==='Birch fixed review'&&state.dom.count.text==='1/1'&&state.dom.host.focus==='draft';
  const before=await snapshot('initial-waiting');checks.waitingTruthful=waiting(before);checks.initialDraftSafe=noSideEffects(before)&&before.dom.host.focus==='draft';
  const initialHost=before.dom.host;
  if(scenario.id==='initial-wait-owned-enter'){
   await page.keyboard.press('Enter');const queued=await snapshot('owned-enter-still-waiting');checks.queuedDraftExact=isDeepStrictEqual(initialHost,queued.dom.host)&&noSideEffects(queued)&&queued.dom.messages.filter(m=>m.type==='PROMPTS_LIST').length===1;
   await page.evaluate(()=>window.replyList('matching'));await page.waitForFunction(()=>document.getElementById('draft').value==='HOST-PRIVATE-CANARY\nBIRCH-EXACT\nAFTER');await page.locator('.pd-root').waitFor({state:'hidden'});
   const inserted=await snapshot('owned-enter-inserted');checks.queuedInsertExact=inserted.dom.host.value==='HOST-PRIVATE-CANARY\nBIRCH-EXACT\nAFTER'&&inserted.dom.host.focus==='draft'&&inserted.dom.messages.filter(m=>m.type==='PROMPTS_RECORD_USAGE').length===1;
  }else if(scenario.id==='initial-failure-enter-retry'){
   await page.evaluate(()=>window.replyList('failure'));const failed=await snapshot('initial-failed');
   checks.failureTruthful=/unavailable|unable|could not|couldn't|failed|problem|error/i.test(failed.dom.title.text)&&/enter.*(retry|try again)|(retry|try again).*enter/i.test(failed.dom.hint.text)&&countAbsent(failed)&&statusExposed(failed)&&statusSafe(failed);
   checks.failureDraftExact=isDeepStrictEqual(initialHost,failed.dom.host)&&noSideEffects(failed);
   await page.keyboard.press('Enter');await page.waitForFunction(()=>window.held.length===1);const retrying=await snapshot('enter-retry-waiting');checks.retryWaiting=waiting(retrying)&&isDeepStrictEqual(initialHost,retrying.dom.host)&&noSideEffects(retrying)&&retrying.dom.messages.filter(m=>m.type==='PROMPTS_LIST').length===2;
   await page.evaluate(()=>window.replyList('matching'));const recovered=await snapshot('retry-ready-without-insert');
   checks.retryOnlyLoads=ready(recovered)&&isDeepStrictEqual(initialHost,recovered.dom.host)&&noSideEffects(recovered);
   if(ready(recovered)&&isDeepStrictEqual(initialHost,recovered.dom.host)){
    await page.keyboard.press('Enter');await page.waitForFunction(()=>document.getElementById('draft').value==='HOST-PRIVATE-CANARY\nBIRCH-EXACT\nAFTER');await page.locator('.pd-root').waitFor({state:'hidden'});const inserted=await snapshot('later-deliberate-enter-inserted');checks.laterInsertExact=inserted.dom.host.focus==='draft'&&inserted.dom.messages.filter(m=>m.type==='PROMPTS_RECORD_USAGE').length===1;
   }else checks.laterInsertExact=false;
  }else if(scenario.id==='confirmed-empty-navigation'){
   await page.evaluate(()=>window.replyList('empty'));const empty=await snapshot('confirmed-empty');checks.confirmedEmpty=empty.dom.title.text==='No matching prompt'&&/esc/i.test(empty.dom.hint.text)&&/tab/i.test(empty.dom.hint.text)&&empty.dom.count.text==='0/0'&&isDeepStrictEqual(initialHost,empty.dom.host)&&noSideEffects(empty);
   await page.keyboard.press('Enter');const ignored=await snapshot('empty-enter');checks.emptyEnterSafe=isDeepStrictEqual(initialHost,ignored.dom.host)&&noSideEffects(ignored);
   await page.keyboard.press('Escape');const escaped=await snapshot('empty-escape');checks.emptyEscape=escaped.dom.rootHidden&&isDeepStrictEqual(initialHost,escaped.dom.host);
   await page.evaluate(()=>window.typeDraft());await page.keyboard.press('Tab');const tabbed=await snapshot('empty-tab-next');checks.emptyTab=tabbed.dom.rootHidden&&tabbed.dom.host.focus==='next'&&tabbed.dom.host.value===initialHost.value&&noSideEffects(tabbed);
  }else if(scenario.id==='protected-target-after-wait'){
   await page.getByLabel('Protected credential',{exact:true}).fill('CREDENTIAL-PRIVATE-CANARY');const protectedBefore=await snapshot('protected-focus-before-reply');
   await page.evaluate(()=>window.replyList('failure'));const protectedAfter=await snapshot('protected-focus-after-failure');checks.protectedNoPalette=protectedBefore.dom.rootHidden&&protectedAfter.dom.rootHidden&&protectedAfter.dom.host.focus==='password'&&protectedAfter.dom.password==='CREDENTIAL-PRIVATE-CANARY'&&protectedAfter.dom.host.value===initialHost.value&&noSideEffects(protectedAfter);
  }else{
   await page.evaluate(()=>window.replyList('matching'));const matched=await snapshot('ready-match');checks.readyMatchExact=ready(matched)&&isDeepStrictEqual(initialHost,matched.dom.host)&&noSideEffects(matched)&&matched.dom.hint.text===(scenario.mode==='ask'?'Enter choose':'Enter insert');
   if(scenario.id==='failed-refresh-keeps-ready-ask'){
    await page.evaluate(()=>{window.settings.insertionMode='prefer-direct';window.refresh();});await page.waitForFunction(()=>window.held.length===1);const reloading=await snapshot('ready-refresh-waiting');checks.refreshPreservesUsable=ready(reloading)&&reloading.dom.hint.text==='Enter choose'&&isDeepStrictEqual(initialHost,reloading.dom.host)&&noSideEffects(reloading);
    await page.evaluate(()=>window.replyList('failure'));const refreshFailed=await snapshot('ready-refresh-failed');checks.failedRefreshKeepsAsk=ready(refreshFailed)&&refreshFailed.dom.hint.text==='Enter choose'&&isDeepStrictEqual(initialHost,refreshFailed.dom.host)&&noSideEffects(refreshFailed)&&statusSafe(refreshFailed);
    await page.keyboard.press('Enter');const choice=await snapshot('ready-enter-after-failed-refresh');checks.actualAskStillPending=isDeepStrictEqual(initialHost,choice.dom.host)&&choice.dom.actions.filter(a=>a.visible).length===2&&noSideEffects(choice);
    if(choice.dom.host.value===initialHost.value&&choice.dom.actions.filter(a=>a.visible).length===2){await page.getByRole('button',{name:'Insert selected prompt',exact:true}).click();await page.waitForFunction(()=>document.getElementById('draft').value==='HOST-PRIVATE-CANARY\nBIRCH-EXACT\nAFTER');await page.locator('.pd-root').waitFor({state:'hidden'});const inserted=await snapshot('ask-insert-after-refresh-failure');checks.readyAskInsert=inserted.dom.host.focus==='draft'&&inserted.dom.messages.filter(m=>m.type==='PROMPTS_RECORD_USAGE').length===1;}else checks.readyAskInsert=false;
   }else{
    await page.keyboard.press('Enter');await page.waitForFunction(()=>document.getElementById('draft').value==='HOST-PRIVATE-CANARY\nBIRCH-EXACT\nAFTER');await page.locator('.pd-root').waitFor({state:'hidden'});const inserted=await snapshot('ready-enter-inserted');checks.readyInsert=inserted.dom.host.focus==='draft'&&inserted.dom.messages.filter(m=>m.type==='PROMPTS_RECORD_USAGE').length===1;
   }
  }
  checks.allStatusPrivacy=observations.every(statusSafe);checks.clipboardNeverCalled=observations.every(s=>s.dom.clipboardCalls.length===0);checks.noPageErrors=errors.length===0;
  const record={id:scenario.id,guardPreflight,observations,errors,checks,pass:Object.values(checks).every(Boolean)};results.push(record);await page.close();await writeFile(output,JSON.stringify({revision,incomplete:true,results},null,2)+'\n');
 }
 const report={evidenceType:'synthetic exact production content in headless loopback host with callback runtime and deterministic list replies; no durable store',revision,dist,contentSha256:hash(source),runnerSha256:hash(await readFile(fileURLToPath(import.meta.url))),scenarioSha256:hash(scenarioBytes),headless:true,grantedPermissions:[],browser:context.browser()?.version(),passed:results.filter(r=>r.pass).length,total:results.length,results};await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,total:report.total,results:results.map(r=>({id:r.id,checks:r.checks}))}));
}finally{await context?.close();await new Promise(done=>server.close(done));await rm(directory,{recursive:true,force:true});}
