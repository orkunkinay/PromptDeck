import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
const [sourceArg, revision, expectedManifestSha, output] = process.argv.slice(2);
if (!output) throw Error('SOURCE REVISION EXPECTED_DIST_MANIFEST_SHA OUTPUT required');
const source=resolve(sourceArg), dist=resolve(source,'dist'), hash=b=>createHash('sha256').update(b).digest('hex');
// Sorted exact options HTML/JS/CSS and content bytes; unrelated package files are excluded.
const html=await readFile(resolve(dist,'src/options/index.html'),'utf8');
const assets=[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m=>m[1].replace(/^\//,''));
const paths=[...new Set(['src/options/index.html','content/index.js',...assets])].sort();
const manifest=[];for(const path of paths)manifest.push({path,sha256:hash(await readFile(resolve(dist,path)))});
const manifestSha=hash(JSON.stringify(manifest));
if(manifestSha!==expectedManifestSha)throw Error('Exact approved asset manifest mismatch; no browser launched: '+manifestSha);
const specBytes=await readFile(new URL('./scenarios.json',import.meta.url)), spec=JSON.parse(specBytes);
const fixtureBytes=await readFile(new URL('./fixture.json',import.meta.url)),fixture=JSON.parse(fixtureBytes);
const report={source,revision,manifest,manifestSha,runnerSha:hash(await readFile(new URL(import.meta.url))),scenariosSha:hash(specBytes),fixtureSha:hash(fixtureBytes),evidenceType:'synthetic actual MV3 saved library, manager DOM/AX and separate owned composer',results:[]};
const save=()=>writeFile(output,JSON.stringify(report,null,2)+'\n');
const temporary=await mkdtemp(resolve(tmpdir(),'pd-reuse-holdout-'));
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Owned reuse composer</title><textarea id="composer" aria-label="Owned composer" style="margin:80px 10px;width:500px;height:200px"></textarea>');});
let context;
const timer=setTimeout(()=>{report.watchdogExpired=true;void context?.close();},spec.caps.watchdogMs);
try{
 await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
 const origin=`http://127.0.0.1:${server.address().port}`;
 context=await chromium.launchPersistentContext(resolve(temporary,'profile'),{headless:true,timeout:spec.caps.launchMs,executablePath:chromium.executablePath(),permissions:[],viewport:spec.viewport,args:[`--disable-extensions-except=${dist}`,`--load-extension=${dist}`]});
 report.browser=context.browser()?.version();
 await context.addInitScript(()=>{
  const calls=[],clipboard=Object.freeze(Object.fromEntries(['read','readText','write','writeText'].map(m=>[m,async()=>{calls.push(m);throw Error('Owned clipboard denial')}])));
  Object.defineProperty(navigator,'clipboard',{configurable:false,value:clipboard});
  const native=document.execCommand.bind(document),exec=(cmd,...args)=>{if(['copy','cut','paste'].includes(String(cmd).toLowerCase())){calls.push('exec:'+cmd);return false}return native(cmd,...args)};document.execCommand=exec;
  window.__guard={calls,intact:()=>navigator.clipboard===clipboard&&document.execCommand===exec};
 });
 const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:10000});const extensionOrigin='chrome-extension://'+new URL(worker.url()).host;
 const setup=await context.newPage();setup.setDefaultTimeout(5000);await setup.goto(extensionOrigin+'/src/options/index.html');await setup.getByLabel('Prompt title',{exact:true}).waitFor();
 const send=message=>setup.evaluate(async message=>{const r=await chrome.runtime.sendMessage(message);if(!r?.ok)throw Error(r?.error);return r.data},message);
 const settings=await send({type:'SETTINGS_GET'});
 async function guard(page){return page.evaluate(async()=>{const g=window.__guard;if(!g?.intact()||g.calls.length)throw Error('Guard unavailable or prior attempt');let rejected=0;for(const m of ['read','readText','write','writeText'])try{await navigator.clipboard[m]('Owned preflight')}catch{rejected++}const commands=['copy','cut','paste'].map(c=>document.execCommand(c)),calls=[...g.calls];g.calls.length=0;if(rejected!==4||commands.some(Boolean)||calls.length!==7)throw Error('Guard preflight failure');return{rejected,commands,calls,intact:g.intact()}})}
 report.setupGuard=await guard(setup);
 async function observe(page,cue){
  const command=page.getByLabel('Command',{exact:true});if(await command.count())await command.scrollIntoViewIfNeeded();
  const cdp=await context.newCDPSession(page);const ax=await cdp.send('Accessibility.getFullAXTree');await cdp.detach();
  const dom=await page.evaluate(cue=>{
   const input=document.querySelector('[aria-label="Command"]'),field=input?.closest('label');
   const result={body:document.body.innerText,commandValue:input?.value,fieldText:field?.innerText??null,cueMatches:(field?.innerText??'').match(/(?:@@|;;)[a-zA-Z0-9_-]+/g)??[],viewport:{width:innerWidth,height:innerHeight},guard:{intact:window.__guard.intact(),calls:[...window.__guard.calls]}};
   if(!field)return{...result,visibleCue:false,geometry:false};
   const walker=document.createTreeWalker(field,NodeFilter.SHOW_TEXT),nodes=[];let text='',n;while((n=walker.nextNode())){nodes.push({n,start:text.length});text+=n.textContent}
   const at=text.indexOf(cue);if(at<0)return{...result,visibleCue:false,geometry:false};
   const start=nodes.findLast(x=>x.start<=at),end=nodes.findLast(x=>x.start<at+cue.length),range=document.createRange();range.setStart(start.n,at-start.start);range.setEnd(end.n,at+cue.length-end.start);
   const rects=[...range.getClientRects()].map(r=>({x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom})),f=field.getBoundingClientRect();
   const geometry=rects.length>0&&rects.every(r=>r.width>0&&r.height>0&&r.x>=f.x-1&&r.right<=f.right+1&&r.x>=-1&&r.right<=innerWidth+1&&r.y>=f.y-1&&r.bottom<=f.bottom+1&&r.y>=-1&&r.bottom<=innerHeight+1);
   return{...result,visibleCue:rects.some(r=>r.width>0&&r.height>0),cueText:range.toString(),rects,fieldRect:{x:f.x,y:f.y,width:f.width,height:f.height,right:f.right},geometry};
  },cue);
  const axNames=ax.nodes.filter(n=>!n.ignored).map(n=>({role:n.role?.value,name:n.name?.value??''}));
  return{...dom,axNames,axCue:axNames.some(n=>n.name.includes(cue))};
 }
 for(const scenario of spec.cases){
  const r={id:scenario.id,states:[],checks:{},errors:[]};report.results.push(r);await save();
  await send({type:'PROMPTS_REPLACE_ALL',prompts:[fixture]});await send({type:'SETTINGS_SAVE',settings:{...settings,trigger:scenario.trigger,insertionMode:'prefer-direct',disabledHosts:[],theme:'dark'}});
  r.savedBefore=await send({type:'PROMPTS_LIST'});r.settings=await send({type:'SETTINGS_GET'});
  const manager=await context.newPage();manager.setDefaultTimeout(5000);manager.on('pageerror',e=>r.errors.push(String(e)));
  if(scenario.holdInitialSettings)await manager.addInitScript(()=>{const native=chrome.runtime.sendMessage.bind(chrome.runtime);window.__heldSettings={received:0,released:false,release:null};chrome.runtime.sendMessage=(message,...rest)=>{if(message?.type!=='SETTINGS_GET')return native(message,...rest);const callback=typeof rest.at(-1)==='function'?rest.pop():null;if(callback)return native(message,...rest,value=>{const error=chrome.runtime.lastError?.message;window.__heldSettings.received++;window.__heldSettings.receipt={value,error};window.__heldSettings.release=()=>{window.__heldSettings.released=true;if(error)throw Error(error);callback(value)}});return native(message,...rest).then(value=>new Promise(done=>{window.__heldSettings.received++;window.__heldSettings.receipt={value};window.__heldSettings.release=()=>{window.__heldSettings.released=true;done(value)}}))}});
  await manager.goto(extensionOrigin+'/src/options/index.html');r.managerGuard=await guard(manager);
  if(scenario.holdInitialSettings){await manager.waitForFunction(()=>window.__heldSettings?.received===1);const unconfirmed=await observe(manager,scenario.cue);r.states.push({label:'settings-unconfirmed',...unconfirmed});r.heldReceipt=await manager.evaluate(()=>window.__heldSettings.receipt);r.checks.unconfirmedSuppressed=!unconfirmed.body.includes(scenario.cue)&&!unconfirmed.axCue;await manager.evaluate(()=>window.__heldSettings.release());}
  await manager.getByLabel('Prompt title',{exact:true}).waitFor();await manager.getByLabel('Command',{exact:true}).waitFor();
  const saved=await observe(manager,scenario.cue);r.states.push({label:'saved-command',...saved});
  r.checks.visibleContiguousCue=saved.visibleCue&&saved.cueText===scenario.cue;r.checks.actualAXCue=saved.axCue;r.checks.narrowGeometry=saved.geometry;r.checks.canonicalCommand=saved.commandValue===fixture.command.slice(1);
  if(saved.visibleCue&&saved.cueText===scenario.cue){
   const page=await context.newPage();page.setDefaultTimeout(5000);page.on('pageerror',e=>r.errors.push(String(e)));const cdp=await context.newCDPSession(page);let isolated;
   cdp.on('Runtime.executionContextCreated',({context:c})=>{if(c.origin===extensionOrigin&&c.auxData?.type==='isolated')isolated=c.id});await cdp.send('Runtime.enable');await page.goto(origin+'/');await page.locator('#promptdeck-root').waitFor({state:'attached'});r.composerGuard=await guard(page);if(isolated===undefined)throw Error('Actual content isolated world unavailable');
   const injected=await cdp.send('Runtime.evaluate',{contextId:isolated,awaitPromise:true,returnByValue:true,expression:`(async()=>{const calls=[],clip=Object.freeze(Object.fromEntries(['read','readText','write','writeText'].map(m=>[m,async()=>{calls.push(m);throw Error('Owned denial')}])));Object.defineProperty(navigator,'clipboard',{value:clip,configurable:false});const native=document.execCommand.bind(document),exec=(c,...a)=>{if(['copy','cut','paste'].includes(String(c).toLowerCase())){calls.push('exec:'+c);return false}return native(c,...a)};document.execCommand=exec;globalThis.__reuseGuard={calls,intact:()=>navigator.clipboard===clip&&document.execCommand===exec};let rejected=0;for(const m of ['read','readText','write','writeText'])try{await navigator.clipboard[m]('Owned preflight')}catch{rejected++}const commands=['copy','cut','paste'].map(c=>document.execCommand(c)),observed=[...calls];calls.length=0;return{intact:__reuseGuard.intact(),rejected,commands,observed}})()`});r.isolatedPreflight=injected.result?.value;if(!r.isolatedPreflight?.intact||r.isolatedPreflight.rejected!==4||r.isolatedPreflight.commands.some(Boolean)||r.isolatedPreflight.observed.length!==7)throw Error('Isolated clipboard guard failed');
   // Readiness retries use the exact visible sequence, not reconstructed syntax.
   let ready=false;for(let i=0;i<8;i++){await page.getByLabel('Owned composer').fill(saved.cueText);await page.waitForTimeout(75);ready=await page.evaluate(title=>document.getElementById('promptdeck-root').shadowRoot.querySelector('.pd-title').textContent===title,fixture.title);if(ready)break}
   r.reuseReady=ready;if(ready)await page.keyboard.press('Enter');await page.waitForTimeout(150);
   r.composer=await page.evaluate(()=>({value:document.getElementById('composer').value,focus:document.activeElement?.id,guard:{intact:__guard.intact(),calls:[...__guard.calls]}}));const g=await cdp.send('Runtime.evaluate',{contextId:isolated,returnByValue:true,expression:'({intact:__reuseGuard.intact(),calls:[...__reuseGuard.calls]})'});r.isolatedAfter=g.result.value;
   r.savedAfter=await send({type:'PROMPTS_LIST'});const before=r.savedBefore[0],after=r.savedAfter[0];r.checks.exactReuse=ready&&r.composer.value===fixture.body&&r.composer.focus==='composer';r.checks.oneStoredUsage=after.usageCount===before.usageCount+1&&after.useCount===before.useCount+1&&after.hostUseStats?.['127.0.0.1']?.useCount===1;const authored=({usageCount,useCount,lastUsedAt,hostUseStats,...other})=>other;r.checks.savedSlashIdentity=after.id===before.id&&after.command===fixture.command&&equal(authored(before),authored(after));r.checks.composerNoClipboard=r.composer.guard.intact&&r.composer.guard.calls.length===0&&r.isolatedAfter?.intact&&r.isolatedAfter.calls.length===0;
   await cdp.detach();await page.close();
  }else{r.reuseNotAttempted='No exact visible cue; do not reconstruct';r.savedAfter=await send({type:'PROMPTS_LIST'});r.checks.exactReuse=false;r.checks.oneStoredUsage=false;r.checks.savedSlashIdentity=equal(r.savedBefore,r.savedAfter)}
  if(scenario.draftChecks){
   for(const value of ['unsaved-orchid','']){await manager.getByLabel('Command',{exact:true}).fill(value);const state=await observe(manager,scenario.cue);r.states.push({label:value?'changed-command-draft':'empty-command-draft',...state});r.checks[value?'changedDraftSuppressed':'emptyDraftSuppressed']=state.cueMatches.length===0&&!state.axCue;}
   const blank=await context.newPage();blank.setDefaultTimeout(5000);await blank.goto(extensionOrigin+'/src/options/index.html');await blank.getByLabel('Prompt title',{exact:true}).waitFor();await blank.getByRole('button',{name:'New prompt',exact:true}).click();const state=await observe(blank,scenario.cue);r.states.push({label:'new-unsaved-draft',...state});r.checks.unsavedSuppressed=state.cueMatches.length===0&&!state.axCue;await blank.close();r.savedAfterDrafts=await send({type:'PROMPTS_LIST'});r.checks.draftsUnpersisted=equal(r.savedAfter,r.savedAfterDrafts);
  }
  r.checks.managerNoClipboard=r.states.every(s=>s.guard.intact&&s.guard.calls.length===0);r.checks.noPageErrors=r.errors.length===0;r.passed=Object.values(r.checks).every(Boolean);await manager.close();await save();
 }
}catch(e){report.observerFailure=String(e.stack??e)}finally{clearTimeout(timer);await context?.close();if(server.listening)await new Promise(done=>server.close(done));await rm(temporary,{recursive:true,force:true});report.cleanup={browserClosed:true,serverClosed:true,ownedProfileRemoved:true};report.passed=report.results.filter(r=>r.passed).length;report.total=report.results.length;await save()}
console.log(JSON.stringify({passed:report.passed,total:report.total,observerFailure:report.observerFailure,results:report.results.map(({id,checks})=>({id,checks})),cleanup:report.cleanup},null,2));
