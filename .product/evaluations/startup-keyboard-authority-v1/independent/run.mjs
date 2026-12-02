import {createServer} from 'node:http';
import {mkdtemp,readFile,writeFile,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const {chromium}=await import(pathToFileURL(resolve('node_modules/playwright-core/index.mjs')));
const [sourceArg,revision,expectedSha,output]=process.argv.slice(2),source=resolve(sourceArg);
const digest=b=>createHash('sha256').update(b).digest('hex'),bundle=await readFile(resolve(source,'dist/content/index.js'));
if(digest(bundle)!==expectedSha)throw Error('Approved SHA mismatch; no browser launch');
const suite=JSON.parse(await readFile(resolve(here,'scenarios.json'),'utf8'));
const root=await mkdtemp(resolve(tmpdir(),'pd063-independent-')),extension=resolve(root,'extension'),profile=resolve(root,'profile');
const result={evidenceType:'synthetic actual MV3 headless startup authority with real callback holds; controlled settings failure explicitly injected',source,revision,contentSha256:digest(bundle),backgroundSha256:digest(await readFile(resolve(source,'dist/background/index.js'))),observers:{},results:[]};
for(const f of ['run.mjs','scenarios.json','boundary-prefix.js'])result.observers[f]=digest(await readFile(resolve(here,f)));
await cp(resolve(source,'dist'),extension,{recursive:true});await writeFile(resolve(extension,'content/index.js'),Buffer.concat([await readFile(resolve(here,'boundary-prefix.js')),Buffer.from('\n'),bundle]));
result.instrumentedContentSha256=digest(await readFile(resolve(extension,'content/index.js')));
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Owned startup fixture</title><textarea id="draft"></textarea><button id="next">Next synthetic control</button>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const now='2026-01-01T00:00:00.000Z',body='COPPER EXACT BODY Ω',command='independent-copper';
const prompt={id:command,title:'Independent Copper',command:`/${command}`,aliases:[],tags:[],description:'Independent startup fixture',body,defaultVersionId:'v1',versions:[{id:'v1',promptId:command,label:'Original',content:body,changelog:'Fixture',createdAt:now,createdBy:'local user',isDefault:true}],variants:[],variables:{},createdAt:now,updatedAt:now,usageCount:0,useCount:0};
let context;
try{
 context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath(),args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});result.browser=context.browser()?.version();
 const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:10000});
 const manager=await context.newPage();await manager.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
 const send=async m=>{const r=await manager.evaluate(async m=>chrome.runtime.sendMessage(m),m);if(!r?.ok)throw Error(JSON.stringify(r));return r.data;};
 for(const scenario of suite.cases){
  const entry={id:scenario.id,scenario,states:[],errors:[]};result.results.push(entry);
  const settings={schemaVersion:1,theme:'system',trigger:scenario.trigger,insertionMode:'prefer-direct',disabledHosts:scenario.disabled?['127.0.0.1']:[],favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false};
  await send({type:'PROMPTS_REPLACE_ALL',prompts:[prompt]});await send({type:'SETTINGS_SAVE',settings});entry.beforePrompts=await send({type:'PROMPTS_LIST'});
  const page=await context.newPage();page.setDefaultTimeout(5000);page.on('pageerror',e=>entry.errors.push(String(e)));
  await page.addInitScript(()=>{window.keys=[];window.inputs=[];document.addEventListener('keydown',e=>{if(!['Enter','Tab'].includes(e.key))return;const receipt={key:e.key,target:e.target.id,trusted:e.isTrusted};window.keys.push(receipt);queueMicrotask(()=>receipt.defaultPrevented=e.defaultPrevented);},true);document.addEventListener('input',e=>window.inputs.push({target:e.target.id,data:e.data,inputType:e.inputType,trusted:e.isTrusted}),true);window.snapshot=()=>{const f=document.getElementById('draft'),p=document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-root');return{value:f.value,selection:[f.selectionStart,f.selectionEnd],focus:document.activeElement.id,rootHidden:p?.hidden??null,palette:p&&!p.hidden?p.innerText:'',keys:structuredClone(window.keys),inputs:structuredClone(window.inputs),trace:JSON.parse(document.documentElement.getAttribute('data-startup-trace')??'[]'),clipboardGuard:document.documentElement.getAttribute('data-readonly-clipboard-guard'),clipboardCalls:JSON.parse(document.documentElement.getAttribute('data-readonly-clipboard')??'[]')};};});
  await page.goto(`http://127.0.0.1:${server.address().port}/${scenario.id}`);
  await page.waitForFunction(()=>document.documentElement.getAttribute('data-held-PROMPTS_LIST')==='1'&&document.documentElement.getAttribute('data-held-SETTINGS_GET')==='1');
  if(scenario.failFirstSettings)await page.evaluate(()=>document.documentElement.setAttribute('data-startup-fail-settings-once','true'));
  const release=async type=>page.evaluate(type=>document.dispatchEvent(new Event('startup-release-'+type)),type);
  const snap=async label=>{await page.waitForTimeout(50);const x=await page.evaluate(()=>window.snapshot());entry.states.push({label,...x});return x;};
  await release(scenario.first);
  // In the failure case, release the failed settings too before the host action.
  if(scenario.failFirstSettings)await release('SETTINGS_GET');
  const initial=`${scenario.typedTrigger??';;'}${command}`;await page.evaluate(value=>{const f=document.getElementById('draft');f.focus();f.value=value;f.setSelectionRange(value.length,value.length);f.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));},initial);
  const before=await snap('before-key');await page.keyboard.press(scenario.key);const afterKey=await snap('after-browser-key');
  await release(scenario.first==='PROMPTS_LIST'?'SETTINGS_GET':'PROMPTS_LIST');let after=await snap('both-initial-delivered');
  const host=scenario.expectedKeyEffect!=='pending-insertion',expectedValue=scenario.expectedKeyEffect==='newline'?initial+'\n':initial,expectedFocus=scenario.expectedKeyEffect==='next'?'next':'draft';
  const usage=s=>s.trace.filter(x=>x.phase==='request'&&x.message.type==='PROMPTS_RECORD_USAGE');
  entry.checks={initialKeyValue:afterKey.value===expectedValue,initialKeyCaret:afterKey.selection[0]===(scenario.expectedKeyEffect==='newline'?initial.length+1:initial.length)&&afterKey.selection[1]===afterKey.selection[0],initialKeyFocus:afterKey.focus===expectedFocus,keyboardAuthority:afterKey.keys.length===1&&afterKey.keys[0].defaultPrevented===!host,noEarlyUsage:usage(afterKey).length===0,noProvisionalPalette:!host||before.rootHidden===true,lateNoReplayOrExactInsertion:after.value===(host?expectedValue:body)&&after.focus===expectedFocus,initialFinalUsage:usage(after).length===(host?0:1)};
  if(scenario.recover){
   await send({type:'SETTINGS_SAVE',settings});await page.waitForFunction(()=>JSON.parse(document.documentElement.getAttribute('data-startup-trace')??'[]').filter(x=>x.phase==='reply'&&x.type==='SETTINGS_GET').length>=2);await page.waitForTimeout(50);
   await page.evaluate(value=>{const f=document.getElementById('draft');f.focus();f.value=value;f.setSelectionRange(value.length,value.length);f.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));},scenario.trigger+command);await snap('recovered-settings-fresh-intent');await page.keyboard.press('Enter');after=await snap('fresh-recovery-action');entry.checks.recoveryExact=after.value===body&&after.focus==='draft'&&usage(after).length===1;
  }
  entry.afterPrompts=await send({type:'PROMPTS_LIST'});const count=scenario.recover||!host?1:0,p=entry.afterPrompts.find(p=>p.id===command);
  entry.checks.persistedUsage=p?.usageCount===count&&p?.useCount===count;
  const authored=({usageCount,useCount,lastUsedAt,hostUseStats,updatedAt,...rest})=>rest;
  entry.checks.authoredUnchanged=JSON.stringify(authored(entry.beforePrompts[0]))===JSON.stringify(authored(p));
  entry.checks.noClipboard=entry.states.every(s=>s.clipboardGuard==='installed'&&s.clipboardCalls.length===0);entry.checks.noPageError=entry.errors.length===0;
  entry.pass=Object.values(entry.checks).every(Boolean);await page.close();
 }
}catch(e){result.error=String(e.stack??e);}finally{await context?.close();await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});result.cleanup={contextClosed:true,serverClosed:true,ownedFilesRemoved:true};}
result.passed=result.results.filter(x=>x.pass).length;result.total=suite.cases.length;result.assertionsPassed=result.results.flatMap(x=>Object.values(x.checks??{})).filter(Boolean).length;result.assertionsTotal=result.results.flatMap(x=>Object.values(x.checks??{})).length;
await writeFile(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:result.passed,total:result.total,assertionsPassed:result.assertionsPassed,assertionsTotal:result.assertionsTotal,error:result.error}));
