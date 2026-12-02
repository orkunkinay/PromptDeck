import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const [dist,revision,output]=process.argv.slice(2);if(!output)throw Error('Usage: run.mjs DIST REVISION NEW_JSON');
const source=await fs.readFile(path.join(dist,'content/index.js'),'utf8');
const server=createServer((_q,r)=>r.end('<!doctype html><title>Owned synthetic input</title><input id="target" aria-label="Synthetic draft">'));
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let browser;const results=[];
try{
 browser=await chromium.launch({headless:true,executablePath:chromium.executablePath()});
 for(const kind of ['ordinary','pending-password','pending-otp']){
  const context=await browser.newContext({permissions:[]});
  try{
   await context.route('**/*',route=>route.request().url().startsWith(`http://127.0.0.1:${server.address().port}/`)?route.continue():route.abort());
   const page=await context.newPage();page.setDefaultTimeout(5000);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.goto(`http://127.0.0.1:${server.address().port}/`);
   await page.evaluate(kind=>{
    const field=document.getElementById('target');field.value='PRE ;;safe POST';field.setSelectionRange(10,10);if(kind==='initial-password')field.type='password';if(kind==='initial-otp')field.autocomplete='one-time-code';
    const date='2026-01-01T00:00:00.000Z';const prompt={id:'synthetic-safe',command:'/safe',title:'Safe synthetic fixture',aliases:[],tags:[],description:'',body:'SYNTHETIC-RESULT',defaultVersionId:'v1',versions:[{id:'v1',promptId:'synthetic-safe',label:'Original',content:'SYNTHETIC-RESULT',createdAt:date,isDefault:true}],variables:{},variants:[],createdAt:date,updatedAt:date,usageCount:0};
    window.messages=[];window.events=[];window.setterWrites=[];window.clipboardCalls=[];
    const descriptor=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');window.nativeValueGet=descriptor.get;window.postReads=0;window.countReads=false;Object.defineProperty(HTMLInputElement.prototype,'value',{...descriptor,get(){if(this===field&&window.countReads)window.postReads++;return descriptor.get.call(this);},set(value){if(this===field)window.setterWrites.push({value,type:this.type,autocomplete:this.autocomplete});return descriptor.set.call(this,value);}});
    for(const type of ['beforeinput','input','change'])field.addEventListener(type,event=>window.events.push({event:type,type:field.type,autocomplete:field.autocomplete}));
    window.ownedClipboard=Object.fromEntries(['read','readText','write','writeText'].map(method=>[method,async()=>{window.clipboardCalls.push(method);if(method==='write'&&window.holdCopy)return new Promise(resolve=>window.releaseCopy=resolve);throw Error('Owned denial');}]));Object.defineProperty(navigator,'clipboard',{value:window.ownedClipboard,configurable:false});const native=document.execCommand.bind(document);window.ownedExec=(command,...args)=>{if(['copy','cut'].includes(command.toLowerCase())){window.clipboardCalls.push(command);return false;}return native(command,...args);};document.execCommand=window.ownedExec;
    window.chrome={runtime:{lastError:undefined,onMessage:{addListener(){},removeListener(){}},sendMessage(message,callback){window.messages.push(structuredClone(message));callback({ok:true,data:message.type==='PROMPTS_LIST'?[prompt]:message.type==='SETTINGS_GET'?{schemaVersion:1,theme:'light',trigger:';;',insertionMode:'ask',disabledHosts:[],favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false}:undefined});}},storage:{onChanged:{addListener(){},removeListener(){}},local:{get:async()=>({})}}};
   },kind);
   const preflight=await page.evaluate(async()=>{const identity=navigator.clipboard===window.ownedClipboard&&document.execCommand===window.ownedExec;let denied=0;for(const method of ['read','readText','write','writeText'])try{await navigator.clipboard[method]('OWNED');}catch{denied++;}const copy=document.execCommand('copy');const calls=[...window.clipboardCalls];window.clipboardCalls=[];return{identity,denied,copy,calls};});
   if(!preflight.identity||preflight.denied!==4||preflight.copy!==false)throw Error('Guard preflight');
   await page.addScriptTag({content:source});await page.waitForFunction(()=>window.messages.some(m=>m.type==='PROMPTS_LIST'));
   const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   await page.evaluate(()=>{const field=document.getElementById('target');field.focus();field.setSelectionRange(10,10);field.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:'e'}));});await settle();
   const snap=()=>page.evaluate(()=>{const field=document.getElementById('target'),shadow=document.querySelector('#promptdeck-root')?.shadowRoot,root=shadow?.querySelector('.pd-root');return{value:window.nativeValueGet.call(field),postReads:window.postReads,type:field.type,autocomplete:field.autocomplete,focus:document.activeElement.id,selection:[field.selectionStart,field.selectionEnd],paletteVisible:!!root&&!root.hidden,title:shadow?.querySelector('.pd-title')?.textContent,messages:structuredClone(window.messages),events:structuredClone(window.events),setterWrites:structuredClone(window.setterWrites),clipboardCalls:[...window.clipboardCalls]};});
   const before=await snap();if(!kind.startsWith('initial-')&&(!before.paletteVisible||before.title!=='Safe synthetic fixture'))throw Error('Ready action precondition');
   await page.evaluate(()=>document.getElementById('target').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true})));await settle();
   await page.evaluate(()=>{const shadow=document.querySelector('#promptdeck-root').shadowRoot;const copy=shadow.querySelector('[aria-label="Copy selected prompt"]');if(!copy||!copy.getClientRects().length)throw Error('Actual Copy choice unavailable');window.events=[];window.setterWrites=[];window.clipboardCalls=[];window.holdCopy=true;copy.click();});
   await page.waitForFunction(()=>typeof window.releaseCopy==='function');
   const pending=await snap();
   await page.evaluate(kind=>{const field=document.getElementById('target');if(kind==='pending-password')field.type='password';if(kind==='pending-otp')field.autocomplete='one-time-code';window.events=[];window.setterWrites=[];window.postReads=0;window.countReads=true;window.releaseCopy();},kind);await settle();
   results.push({kind,preflight,before,pending,after:await snap(),errors});
  }finally{await context.close();}
 }
}finally{await browser?.close();server.closeAllConnections();await new Promise(done=>server.close(done));}
await fs.writeFile(output,JSON.stringify({kind:'synthetic-headless-held-owned-copy-discovery',revision,contentSha256:createHash('sha256').update(source).digest('hex'),browserClosed:true,serverClosed:true,results},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(results.map(x=>({kind:x.kind,beforeVisible:x.before.paletteVisible,value:x.after.value,type:x.after.type,autocomplete:x.after.autocomplete,setterWrites:x.after.setterWrites.length,usage:x.after.messages.filter(m=>m.type==='PROMPTS_RECORD_USAGE').length,clipboard:x.after.clipboardCalls,postReads:x.after.postReads}))));
