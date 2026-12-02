import {createServer} from 'node:http';
import {mkdtemp,readFile,writeFile,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url)),{chromium}=await import(pathToFileURL(resolve('node_modules/playwright-core/index.mjs')));
const [sourceArg,revision,expectedSha,output]=process.argv.slice(2),source=resolve(sourceArg),digest=b=>createHash('sha256').update(b).digest('hex');
const bundle=await readFile(resolve(source,'dist/content/index.js'));if(digest(bundle)!==expectedSha)throw Error('Approved SHA mismatch; no browser launch');
const suite={cases:JSON.parse(await readFile(resolve(here,'scenarios.json'),'utf8')),evidence:'synthetic actual MV3 trusted headless keyboard authority supplement'},root=await mkdtemp(resolve(tmpdir(),'pd065-keyboard-')),extension=resolve(root,'extension'),profile=resolve(root,'profile');
const result={evidenceType:suite.evidence,source,revision,contentSha256:digest(bundle),backgroundSha256:digest(await readFile(resolve(source,'dist/background/index.js'))),observers:{},results:[]};
for(const f of ['run.mjs','scenarios.json','boundary-prefix.js'])result.observers[f]=digest(await readFile(resolve(here,f)));
await cp(resolve(source,'dist'),extension,{recursive:true});await writeFile(resolve(extension,'content/index.js'),Buffer.concat([await readFile(resolve(here,'boundary-prefix.js')),Buffer.from('\n'),bundle]));result.instrumentedContentSha256=digest(await readFile(resolve(extension,'content/index.js')));
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Owned nested HTML editing fixture</title><div id="editor" tabindex="0" contenteditable="true"></div><button id="other">Other owned control</button>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const stamp='2026-01-01T00:00:00.000Z',body='BODY_independent-alpha',token=';;independent-alpha';
const fixture={id:'independent-alpha',title:'Synthetic independent-alpha',command:'/independent-alpha',aliases:[],tags:[],description:'Frozen nested HTML holdout',body,defaultVersionId:'v1',versions:[{id:'v1',promptId:'independent-alpha',label:'Original',content:body,changelog:'Fixture',createdAt:stamp,createdBy:'local user',isDefault:true}],variants:[],variables:{},createdAt:stamp,updatedAt:stamp,usageCount:0,useCount:0};
const authored=({usageCount,useCount,lastUsedAt,hostUseStats,updatedAt,...rest})=>rest;
let context;
try{
 context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath(),args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});result.browser=context.browser()?.version();
 const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:10000}),manager=await context.newPage();await manager.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
 const send=async message=>{const reply=await manager.evaluate(m=>chrome.runtime.sendMessage(m),message);if(!reply?.ok)throw Error(JSON.stringify(reply));return reply.data;};
 for(const scenario of suite.cases){
  const entry={id:scenario.id,scenario,states:[],errors:[]};result.results.push(entry);
  await send({type:'PROMPTS_REPLACE_ALL',prompts:[fixture]});await send({type:'SETTINGS_SAVE',settings:{schemaVersion:1,theme:'system',trigger:';;',insertionMode:'prefer-direct',disabledHosts:[],favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false}});entry.beforePrompts=await send({type:'PROMPTS_LIST'});
  const page=await context.newPage();page.setDefaultTimeout(5000);page.on('pageerror',e=>entry.errors.push(String(e)));
  await page.addInitScript(()=>{
   window.keys=[];window.hostKeys=[];window.inputs=[];
   document.addEventListener('keydown',e=>{if(!['Enter','Tab'].includes(e.key))return;const receipt={key:e.key,target:e.target.id,trusted:e.isTrusted};window.keys.push(receipt);setTimeout(()=>receipt.defaultPrevented=e.defaultPrevented,0);},true);
   document.addEventListener('keydown',e=>{if(['Enter','Tab'].includes(e.key)&&!e.defaultPrevented)window.hostKeys.push({key:e.key,target:e.target.id,trusted:e.isTrusted});});
   document.addEventListener('input',e=>{if(e.target.id==='editor')window.inputs.push({data:e.data,inputType:e.inputType,trusted:e.isTrusted});},true);
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/${scenario.id}`);await page.waitForFunction(()=>document.documentElement.getAttribute('data-pd056-held')==='1');await page.evaluate(()=>document.dispatchEvent(new Event('pd056-release')));await page.waitForTimeout(50);
  await page.evaluate(()=>{
   window.snapshot=()=>{const e=document.getElementById('editor'),p=document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-root'),s=getSelection();return{text:e.textContent,html:e.innerHTML,editable:e.isContentEditable,focus:document.activeElement?.id,selection:{anchor:s?.anchorNode?.nodeName,anchorOffset:s?.anchorOffset,focus:s?.focusNode?.nodeName,focusOffset:s?.focusOffset},rootHidden:p?.hidden??null,palette:p&&!p.hidden?p.innerText:'',keys:structuredClone(window.keys),hostKeys:structuredClone(window.hostKeys),inputs:structuredClone(window.inputs),clipboardGuard:document.documentElement.getAttribute('data-readonly-clipboard-guard'),clipboardCalls:JSON.parse(document.documentElement.getAttribute('data-readonly-clipboard')??'[]'),trace:JSON.parse(document.documentElement.getAttribute('data-pd056-trace')??'[]')};};
   const e=document.getElementById('editor');e.textContent='';e.focus();const r=document.createRange();r.selectNodeContents(e);r.collapse(false);getSelection().removeAllRanges();getSelection().addRange(r);
  });
  // Browser protocol typing is trusted in this headless page, not physical or OS input.
  await page.keyboard.type(token);await page.waitForFunction(()=>document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-title')?.textContent==='Synthetic independent-alpha');
  entry.open=await page.evaluate(()=>window.snapshot());
  if(scenario.lost)await page.evaluate(()=>document.getElementById('editor').contentEditable='false');
  entry.before=await page.evaluate(()=>window.snapshot());if(entry.before.focus!=='editor')throw Error('Host focus did not survive contenteditable loss');
  await page.keyboard.press(scenario.key);await page.waitForTimeout(150);entry.afterFirst=await page.evaluate(()=>window.snapshot());
  await page.keyboard.press('Tab');await page.waitForTimeout(150);entry.after=await page.evaluate(()=>window.snapshot());entry.afterPrompts=await send({type:'PROMPTS_LIST'});
  const a=entry.after,f=entry.afterFirst,count=scenario.lost?0:1,p=entry.afterPrompts.find(p=>p.id===fixture.id),usage=a.trace.filter(x=>x.phase==='request'&&x.message.type==='PROMPTS_RECORD_USAGE'),replies=a.trace.filter(x=>x.phase==='reply'&&x.type==='PROMPTS_RECORD_USAGE');
  entry.checks={readyPalette:entry.open.rootHidden===false&&entry.open.inputs.some(e=>e.trusted),focusRetainedBeforeKey:entry.before.focus==='editor',exactDraft:f.text===(scenario.lost?token:body)&&a.text===f.text,firstKeyTrusted:f.keys.length===1&&f.keys[0].trusted,firstKeyAuthority:f.keys[0]?.defaultPrevented===!scenario.lost,firstKeyHostDelivery:scenario.lost?f.hostKeys.length===1&&f.hostKeys[0].key===scenario.key:f.hostKeys.length===0,noStalePalette:f.rootHidden===true&&a.rootHidden===true,secondTabNative:a.keys.length===2&&a.keys[1]?.key==='Tab'&&a.keys[1]?.trusted&&a.keys[1]?.defaultPrevented===false,secondTabDestination:a.focus==='other',secondTabHostDelivery:a.hostKeys.length===(scenario.lost?2:1)&&a.hostKeys.at(-1)?.key==='Tab',selectionUnchangedOnBlocked:!scenario.lost||JSON.stringify(f.selection)===JSON.stringify(entry.before.selection),blockedNoExtensionInput:!scenario.lost||f.inputs.length===entry.before.inputs.length,usageRequests:usage.length===count&&usage.every(x=>x.message.id===fixture.id),usageReplies:replies.length===count&&replies.every(x=>x.response?.ok),persistedUsage:p?.usageCount===count&&p?.useCount===count,authoredExact:JSON.stringify(authored(entry.beforePrompts[0]))===JSON.stringify(authored(p)),noClipboard:a.clipboardCalls.length===0,clipboardBarrier:a.clipboardGuard==='installed',noPageErrors:entry.errors.length===0};
  entry.pass=Object.values(entry.checks).every(Boolean);await page.close();
 }
}catch(e){result.error=String(e.stack??e);}finally{await context?.close();await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});result.cleanup={contextClosed:true,serverClosed:true,ownedFilesRemoved:true};}
result.passed=result.results.filter(x=>x.pass).length;result.total=suite.cases.length;result.assertionsPassed=result.results.flatMap(x=>Object.values(x.checks??{})).filter(Boolean).length;result.assertionsTotal=result.results.flatMap(x=>Object.values(x.checks??{})).length;
await writeFile(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:result.passed,total:result.total,assertionsPassed:result.assertionsPassed,assertionsTotal:result.assertionsTotal,error:result.error}));
