import {createServer} from 'node:http';
import {mkdtemp,readFile,writeFile,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const {chromium}=await import(pathToFileURL(resolve('node_modules/playwright-core/index.mjs')));
const source=resolve(process.argv[2]), revision=process.argv[3], target=process.argv[4];
const root=await mkdtemp(resolve(tmpdir(),'pd059-independent-')),extension=resolve(root,'extension'),profile=resolve(root,'profile');
const suite=JSON.parse(await readFile(resolve(here,'scenarios.json'),'utf8'));
const digest=(b)=>createHash('sha256').update(b).digest('hex');
const bundle=await readFile(resolve(source,'dist/content/index.js')),prefix=await readFile(resolve(here,'boundary-prefix.js'));
const result={evidenceType:suite.evidence,source,revision,node:process.version,artifacts:{content:digest(bundle),background:digest(await readFile(resolve(source,'dist/background/index.js')))},observers:{},results:[]};
for(const f of ['run.mjs','scenarios.json','boundary-prefix.js'])result.observers[f]=digest(await readFile(resolve(here,f)));
await cp(resolve(source,'dist'),extension,{recursive:true});
await writeFile(resolve(extension,'content/index.js'),Buffer.concat([prefix,Buffer.from('\n'),bundle]));
result.instrumentedContent=digest(await readFile(resolve(extension,'content/index.js')));
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Owned synthetic pending intent</title><textarea id="a"></textarea><textarea id="b"></textarea>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let context;
const make=(id)=>({id,title:`Synthetic ${id}`,command:`/${id}`,aliases:[],tags:[],description:'frozen independent holdout',body:`BODY_${id}`,defaultVersionId:'v1',versions:[{id:'v1',promptId:id,label:'Original',content:`BODY_${id}`,changelog:'Created fixture',createdAt:'2026-01-01T00:00:00.000Z',createdBy:'local user',isDefault:true}],variants:[],variables:{},createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z',usageCount:0,useCount:0});
const fixtures=[make('independent-alpha'),make('independent-bravo')];
const authored=(prompts)=>prompts.map(({usageCount,useCount,lastUsedAt,hostUseStats,updatedAt,...rest})=>rest).sort((a,b)=>a.id.localeCompare(b.id));
try {
 context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath(),args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
 result.browserVersion=context.browser()?.version();
 const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:10000});
 const extensionId=new URL(worker.url()).host;
 const manager=await context.newPage();await manager.goto(`chrome-extension://${extensionId}/src/options/index.html`);
 const send=async(message)=>manager.evaluate(async m=>await chrome.runtime.sendMessage(m),message);
 const requireOk=(response)=>{if(!response?.ok)throw new Error(`Actual runtime error: ${JSON.stringify(response)}`);return response.data;};
 for(const scenario of suite.cases){
  const entry={id:scenario.id,expected:scenario.expected,observations:[]};result.results.push(entry);
  entry.seed=requireOk(await send({type:'PROMPTS_REPLACE_ALL',prompts:fixtures}));
  entry.settings=requireOk(await send({type:'SETTINGS_SAVE',settings:{schemaVersion:1,theme:'system',trigger:';;',insertionMode:'prefer-direct',disabledHosts:[],favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false}}));
  entry.beforePrompts=requireOk(await send({type:'PROMPTS_LIST'}));
  const page=await context.newPage();page.setDefaultTimeout(5000);
  await page.addInitScript(()=>{
   window.insertions=[];window.actualInputs=[];window.clipboardCalls=[];
   const forbidden=async(text)=>{window.clipboardCalls.push(text);throw new Error('Test disallows clipboard');};
   Object.defineProperty(navigator,'clipboard',{value:{writeText:forbidden,readText:async()=>{throw new Error('Test disallows clipboard');}},configurable:true});
   document.addEventListener('beforeinput',e=>{if(e.data?.startsWith('BODY_'))window.insertions.push({target:e.target.id,data:e.data,inputType:e.inputType});},true);
   document.addEventListener('input',e=>{if(e.data?.startsWith('BODY_'))window.actualInputs.push({target:e.target.id,data:e.data,inputType:e.inputType});},true);
   window.snapshot=()=>({a:document.getElementById('a')?.value,b:document.getElementById('b')?.value,active:document.activeElement?.id,readonly:document.getElementById('a')?.readOnly,clipboardGuard:document.documentElement.getAttribute('data-readonly-clipboard-guard'),blockedClipboard:JSON.parse(document.documentElement.getAttribute('data-readonly-clipboard')??'[]'),selection:['a','b'].map(id=>{const f=document.getElementById(id);return {id,start:f?.selectionStart,end:f?.selectionEnd};}),actualInputs:structuredClone(window.actualInputs),insertions:structuredClone(window.insertions),clipboardCalls:structuredClone(window.clipboardCalls),trace:JSON.parse(document.documentElement.getAttribute('data-pd056-trace')??'[]'),held:document.documentElement.getAttribute('data-pd056-held'),paletteText:document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-root')?.textContent});
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/${scenario.id}`);
  await page.waitForFunction(()=>document.documentElement.getAttribute('data-pd056-held')==='1');
  for(const action of scenario.actions){
   if(action==='release')await page.evaluate(()=>document.dispatchEvent(new Event('pd056-release')));
   else if(action==='readonly A')await page.evaluate(()=>{document.getElementById('a').readOnly=true;});
   else if(action==='writable A')await page.evaluate(()=>{document.getElementById('a').readOnly=false;});
   else if(action==='input A')await page.evaluate(()=>{const old=document.getElementById('a');const e=document.createElement('input');e.id='a';e.type='text';old.replaceWith(e);});
   else if(action==='flip during beforeinput')await page.evaluate(()=>document.addEventListener('beforeinput',e=>{if(e.data?.startsWith('BODY_'))e.target.readOnly=true;},{capture:true,once:true}));
   else if(action==='settle')await page.waitForTimeout(150);
   else if(action==='ready')await page.waitForFunction(()=>document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-title')?.textContent==='Synthetic independent-alpha');
   else if(action.startsWith('type ')){
    const [,field,name]=action.split(' ');await page.evaluate(({field,name})=>{const e=document.getElementById(field.toLowerCase());e.focus();e.value=`;;independent-${name}`;e.setSelectionRange(e.value.length,e.value.length);e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:e.value}));},{field,name});
   }else{
    const [key,field]=action.split(' ');await page.evaluate(({key,field})=>document.getElementById(field.toLowerCase()).dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true})),{key,field});
   }
   entry.observations.push({action,snapshot:await page.evaluate(()=>window.snapshot())});
  }
  // Bounded non-performance observation: both callback completion and async usage persistence settle.
  await page.waitForFunction(()=>document.documentElement.getAttribute('data-pd056-held')==='0');
  await page.waitForTimeout(150);
  entry.after=await page.evaluate(()=>window.snapshot());
  entry.afterPrompts=requireOk(await send({type:'PROMPTS_LIST'}));
  const e=scenario.expected,a=entry.after;
  const usageRequests=a.trace.filter(x=>x.phase==='request'&&x.message.type==='PROMPTS_RECORD_USAGE').map(x=>x.message);
  const usageReplies=a.trace.filter(x=>x.phase==='reply'&&x.type==='PROMPTS_RECORD_USAGE');
  const counter=(id,key)=>entry.afterPrompts.find(p=>p.id===id)?.[key];
  const checkpoint=entry.observations.find(x=>x.action==='settle')?.snapshot;
  const expectedTarget=e.bravoUsage?'b':'a',expectedId=e.bravoUsage?'independent-bravo':'independent-alpha';
  entry.checks={exactDrafts:a.a===e.a&&a.b===e.b,exactCaret:a.selection[0].start===e.caret&&a.selection[0].end===e.caret,expectedReadonly:a.readonly===e.readonly,extensionInputCount:a.actualInputs.length===e.inputs,activeElement:a.active===e.active,exactInsertionCount:a.insertions.length===e.insertions,exactInsertionTarget:a.insertions.every(x=>x.target===expectedTarget&&x.data===`BODY_${expectedId}`),usageRequestCount:usageRequests.length===e.alphaUsage+e.bravoUsage,usageReplySuccess:usageReplies.length===e.alphaUsage+e.bravoUsage&&usageReplies.every(x=>x.response?.ok),exactUsageRequests:usageRequests.every(x=>x.id===expectedId&&x.host==='127.0.0.1'),persistedUsage:counter('independent-alpha','usageCount')===e.alphaUsage&&counter('independent-alpha','useCount')===e.alphaUsage&&counter('independent-bravo','usageCount')===e.bravoUsage&&counter('independent-bravo','useCount')===e.bravoUsage,authoredUnchanged:JSON.stringify(authored(entry.beforePrompts))===JSON.stringify(authored(entry.afterPrompts)),noClipboard:a.clipboardCalls.length===0&&a.blockedClipboard.length===0,clipboardBarrier:a.clipboardGuard==='installed',recoveryBlockedCheckpoint:!scenario.checkpoint||(checkpoint?.a===';;independent-alpha'&&checkpoint?.actualInputs.length===0&&checkpoint?.insertions.length===0&&!checkpoint?.trace.some(x=>x.phase==='request'&&x.message.type==='PROMPTS_RECORD_USAGE')&&checkpoint?.blockedClipboard.length===0),noFalseSuccess:!/(Copied —|Copied to clipboard|Inserted successfully)/i.test(a.paletteText??''),noRuntimeErrors:!a.trace.some(x=>x.phase==='transport-error'||(x.phase==='reply'&&!x.response?.ok))};
  entry.pass=Object.values(entry.checks).every(Boolean);await page.close();
 }
} catch(error){result.error=String(error.stack??error);} finally {
 await context?.close();await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});result.temporaryFilesRemoved=true;result.serverClosed=true;
}
result.passed=result.results.filter(x=>x.pass).length;result.total=suite.cases.length;
result.assertionsPassed=result.results.flatMap(x=>Object.values(x.checks??{})).filter(Boolean).length;result.assertionsTotal=result.results.flatMap(x=>Object.values(x.checks??{})).length;
await writeFile(target,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:result.passed,total:result.total,assertionsPassed:result.assertionsPassed,assertionsTotal:result.assertionsTotal,error:result.error}));
