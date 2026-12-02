import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [dist,revision,output]=process.argv.slice(2), script=await readFile(resolve(dist,'content/index.js'),'utf8');
const profile=await mkdtemp(resolve(tmpdir(),'pd-status-headless-'));
const server=createServer((_q,r)=>{r.setHeader('Content-Type','text/html');r.end('<!doctype html><title>Owned status discovery</title><textarea id="draft" aria-label="Synthetic draft"></textarea>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const report={revision,dist,contentSha256:createHash('sha256').update(script).digest('hex'),evidenceType:'synthetic headless actual production content bundle with callback runtime mock and controlled list replies',results:[]};
let context;
try{
 context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath(),permissions:[],viewport:{width:640,height:480}});
 report.browser=context.browser()?.version();
 for(const mode of ['initial-matching','initial-empty','initial-failure-retry','refresh-failure-preserve']){
  const page=await context.newPage(), cdp=await context.newCDPSession(page), errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(()=>{
   const stamp='2026-01-01T00:00:00.000Z';
   window.fixture={id:'cedar',title:'Cedar reusable review',command:'/cedar',aliases:[],tags:[],description:'',body:'CEDAR EXACT BODY',defaultVersionId:'v1',versions:[{id:'v1',promptId:'cedar',label:'Original',content:'CEDAR EXACT BODY',createdAt:stamp,isDefault:true}],variants:[],variables:{},createdAt:stamp,updatedAt:stamp,usageCount:0};
   window.messages=[];window.held=[];window.storageListeners=[];window.copies=0;
   const deny=()=>{window.copies++;throw Error('Clipboard prohibited in discovery')};
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>deny()}});document.execCommand=deny;
   window.chrome={runtime:{lastError:undefined,onMessage:{addListener(){},removeListener(){}},sendMessage(m,cb){window.messages.push(structuredClone(m));if(m.type==='PROMPTS_LIST')window.held.push(cb);else if(m.type==='SETTINGS_GET')cb({ok:true,data:{schemaVersion:1,theme:'system',trigger:';;',insertionMode:'prefer-direct',disabledHosts:[],favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false}});else cb({ok:true});}},storage:{onChanged:{addListener(f){window.storageListeners.push(f)},removeListener(){}}}};
   window.type=value=>{const e=document.getElementById('draft');e.focus();e.value=value;e.setSelectionRange(value.length,value.length);e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));};
   window.reply=kind=>{const cb=window.held.shift();if(!cb)throw Error('No pending library callback');cb(kind==='failure'?{ok:false,error:'Synthetic library unavailable'}:{ok:true,data:kind==='empty'?[]:[window.fixture]});};
   window.refresh=()=>window.storageListeners.forEach(f=>f({'promptdeck.state':{oldValue:{},newValue:{}}},'local'));
  });
  await page.addScriptTag({content:script});await page.waitForFunction(()=>window.held.length===1);
  const states=[];report.results.push({mode,states,errors});
  async function snap(label){
   const dom=await page.evaluate(()=>{const e=document.getElementById('draft'),s=document.querySelector('#promptdeck-root').shadowRoot;return{draft:e.value,focus:document.activeElement.id,selection:[e.selectionStart,e.selectionEnd],title:s.querySelector('.pd-title').textContent,hint:s.querySelector('.pd-hint').textContent,hintHidden:s.querySelector('.pd-hint').hidden,count:s.querySelector('.pd-count').textContent,rootHidden:s.querySelector('.pd-root').hidden,visibleText:[...s.querySelectorAll('*')].filter(e=>e.getClientRects().length&&e.children.length===0).map(e=>e.textContent),pending:window.held.length,messages:window.messages,copies:window.copies}});
   const ax=await cdp.send('Accessibility.getFullAXTree');states.push({label,dom,ax:ax.nodes.filter(n=>!n.ignored).map(n=>({role:n.role?.value,name:n.name?.value}))});
  }
  await page.evaluate(()=>window.type(';;cedar'));await snap('waiting-first-list');
  if(mode==='initial-empty'){
   await page.evaluate(()=>window.reply('empty'));await page.waitForTimeout(20);await snap('successful-empty');
  }else if(mode==='initial-failure-retry'){
   await page.evaluate(()=>window.reply('failure'));await page.waitForTimeout(20);await snap('failed-first-list');
   await page.evaluate(()=>window.type(';;ced'));await snap('retry-pending-after-input');
   await page.evaluate(()=>window.reply('matching'));await page.waitForTimeout(20);await snap('retry-matching');
  }else{
   await page.evaluate(()=>window.reply('matching'));await page.waitForTimeout(20);await snap('successful-matching');
   if(mode==='refresh-failure-preserve'){
    await page.evaluate(()=>window.refresh());await page.waitForFunction(()=>window.held.length===1);await snap('refresh-pending');
    await page.evaluate(()=>window.reply('failure'));await page.waitForTimeout(20);await snap('refresh-failed');
    await page.evaluate(()=>window.type(';;ced'));await snap('input-after-refresh-failure');
   }
  }
  await cdp.detach();await page.close();
 }
}catch(e){report.error=String(e.stack??e)}finally{await context?.close();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true});report.cleanup={contextClosed:true,serverClosed:true,profileRemoved:true};}
await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({error:report.error,results:report.results.map(r=>({mode:r.mode,states:r.states.map(s=>({label:s.label,...s.dom, messages:s.dom.messages.length,ax:undefined}))})),cleanup:report.cleanup},null,2));
