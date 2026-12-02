import {createServer} from 'node:http';
import {mkdtemp,readFile,writeFile,cp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url)),{chromium}=await import(pathToFileURL(resolve('node_modules/playwright-core/index.mjs')));
const [sourceArg,revision,expectedSha,output]=process.argv.slice(2),source=resolve(sourceArg),digest=b=>createHash('sha256').update(b).digest('hex');
const bundle=await readFile(resolve(source,'dist/content/index.js'));if(digest(bundle)!==expectedSha)throw Error('Approved SHA mismatch; no browser launch');
const suite=JSON.parse(await readFile(resolve(here,'scenarios.json'),'utf8')),root=await mkdtemp(resolve(tmpdir(),'pd065-independent-')),extension=resolve(root,'extension'),profile=resolve(root,'profile');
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
  await page.goto(`http://127.0.0.1:${server.address().port}/${scenario.id}`);await page.waitForFunction(()=>document.documentElement.getAttribute('data-pd056-held')==='1');
  await page.evaluate(()=>document.dispatchEvent(new Event('pd056-release')));await page.waitForTimeout(50);
  await page.evaluate(({scenario,token,body})=>{
   const editor=document.getElementById('editor');if(scenario.route==='class-rich')editor.className='ProseMirror';if(scenario.route==='plaintext')editor.contentEditable='plaintext-only';
   editor.innerHTML='LEAD <em id="kept">stable</em><span id="command"> '+token+' TAIL</span>';window.beforeEvents=[];window.inputEvents=[];window.hostMutation=null;
   const path=node=>{if(!node)return null;if(node===editor)return [];const p=[];for(let n=node;n&&n!==editor;n=n.parentNode){if(!n.parentNode||!editor.contains(n))return {outside:n.nodeName};p.unshift([...n.parentNode.childNodes].indexOf(n));}return p;};
   window.snapshot=()=>{const s=getSelection();return{text:editor.textContent,html:editor.innerHTML,editable:editor.isContentEditable,attribute:editor.contentEditable,focus:document.activeElement?.id,selection:{anchor:path(s?.anchorNode),anchorOffset:s?.anchorOffset,focus:path(s?.focusNode),focusOffset:s?.focusOffset},beforeEvents:structuredClone(window.beforeEvents),inputEvents:structuredClone(window.inputEvents),kept:document.getElementById('kept')?.textContent,clipboardGuard:document.documentElement.getAttribute('data-readonly-clipboard-guard'),clipboardCalls:JSON.parse(document.documentElement.getAttribute('data-readonly-clipboard')??'[]'),trace:JSON.parse(document.documentElement.getAttribute('data-pd056-trace')??'[]'),palette:document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-root')?.textContent};};
   document.addEventListener('beforeinput',event=>{if(event.data!==body||!editor.contains(event.target)&&event.target!==editor)return;window.beforeEvents.push({target:event.target.id,data:event.data,inputType:event.inputType});if(scenario.mode.startsWith('before-off')){editor.contentEditable='false';if(scenario.mode==='before-off-new-selection'){const n=document.getElementById('kept').firstChild;getSelection().setBaseAndExtent(n,2,n,2);}window.hostMutation=window.snapshot();}},true);
   document.addEventListener('input',event=>{if(event.target===editor)window.inputEvents.push({target:event.target.id,data:event.data,inputType:event.inputType,trusted:event.isTrusted});},true);
   editor.focus();const n=document.getElementById('command').firstChild;getSelection().setBaseAndExtent(n,token.length+1,n,token.length+1);editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:token}));window.inputEvents=[];
  },{scenario,token,body});
  await page.waitForFunction(()=>document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-title')?.textContent==='Synthetic independent-alpha');
  if(scenario.mode==='ready-inherit')await page.evaluate(()=>document.getElementById('editor').contentEditable='inherit');
  entry.before=await page.evaluate(()=>window.snapshot());entry.states.push({label:'before-action',...entry.before});
  await page.evaluate(()=>document.getElementById('editor').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})));await page.waitForTimeout(150);
  entry.after=await page.evaluate(()=>window.snapshot());entry.hostMutation=await page.evaluate(()=>window.hostMutation);entry.states.push({label:'after-action',...entry.after});entry.afterPrompts=await send({type:'PROMPTS_LIST'});
  const a=entry.after,b=entry.before,count=scenario.blocked?0:1,requests=a.trace.filter(x=>x.phase==='request'&&x.message.type==='PROMPTS_RECORD_USAGE'),replies=a.trace.filter(x=>x.phase==='reply'&&x.type==='PROMPTS_RECORD_USAGE'),p=entry.afterPrompts.find(p=>p.id===fixture.id);
  const expectedSelection=scenario.selectionOwner==='host'?entry.hostMutation?.selection:b.selection;
  entry.checks={exactText:a.text===(scenario.blocked?b.text:'LEAD stable '+body+' TAIL'),blockedHtmlExact:!scenario.blocked||a.html===b.html,keptMarkup:a.kept==='stable'&&a.html.includes('<em id="kept">stable</em>'),focus:a.focus==='editor',selectionAuthority:!scenario.blocked||JSON.stringify(a.selection)===JSON.stringify(expectedSelection),editability:a.editable===!scenario.blocked,beforeinputCount:a.beforeEvents.length===scenario.beforeCount,actualInputCount:scenario.blocked?a.inputEvents.length===0:a.inputEvents.length>=1,usageRequests:requests.length===count&&requests.every(x=>x.message.id===fixture.id&&x.message.host==='127.0.0.1'),usageReplies:replies.length===count&&replies.every(x=>x.response?.ok),persistedCounters:p?.usageCount===count&&p?.useCount===count,authoredExact:JSON.stringify(authored(entry.beforePrompts[0]))===JSON.stringify(authored(p)),noClipboard:a.clipboardCalls.length===0,clipboardBarrier:a.clipboardGuard==='installed',noPageErrors:entry.errors.length===0,noRuntimeErrors:!a.trace.some(x=>x.phase==='transport-error'||x.phase==='reply'&&!x.response?.ok)};
  entry.pass=Object.values(entry.checks).every(Boolean);await page.close();
 }
}catch(e){result.error=String(e.stack??e);}finally{await context?.close();await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true});result.cleanup={contextClosed:true,serverClosed:true,ownedFilesRemoved:true};}
result.passed=result.results.filter(x=>x.pass).length;result.total=suite.cases.length;result.assertionsPassed=result.results.flatMap(x=>Object.values(x.checks??{})).filter(Boolean).length;result.assertionsTotal=result.results.flatMap(x=>Object.values(x.checks??{})).length;
await writeFile(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:result.passed,total:result.total,assertionsPassed:result.assertionsPassed,assertionsTotal:result.assertionsTotal,error:result.error}));
