import {createServer} from 'node:http';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(resolve('node_modules/playwright-core/index.mjs')));
const source=resolve(process.argv[2]);
const script=await readFile(resolve(source,'dist/content/index.js'),'utf8');
const profile=await mkdtemp(resolve(tmpdir(),'pd056-headless-'));
const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Synthetic pending refresh</title><textarea id="a"></textarea><textarea id="b"></textarea>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let context;
const output={evidenceType:'synthetic headless Chromium actual built content with test-only mocked runtime reply hold',source,revision:process.argv[3],contentSha256:createHash('sha256').update(script).digest('hex'),node:process.version,results:[]};
try {
 context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath()});
 output.browserVersion=context.browser()?.version();
 for(const mode of (process.argv[5] ? [process.argv[5]] : ['pending-switch','pending-unchanged','ready-control'])){
  const page=await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(()=>{
   const make=(id)=>({id,title:`Synthetic ${id}`,command:`/${id}`,aliases:[],tags:[],description:'',body:`BODY_${id}`,defaultVersionId:'v1',versions:[{id:'v1',promptId:id,label:'Original',content:`BODY_${id}`,createdAt:'2026-01-01T00:00:00.000Z',createdBy:'local user',isDefault:true}],variants:[],variables:{},createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z',usageCount:0});
   window.receipts=[];window.held=[];
   window.chrome={runtime:{lastError:undefined,onMessage:{addListener(){},removeListener(){}},sendMessage(message,callback){window.receipts.push(structuredClone(message));if(message.type==='PROMPTS_LIST')window.held.push(()=>callback({ok:true,data:[make('alpha'),make('bravo')]}));else if(message.type==='SETTINGS_GET')callback({ok:true,data:{schemaVersion:1,theme:'system',trigger:';;',insertionMode:'prefer-direct',disabledHosts:[],favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false}});else callback({ok:true});}},storage:{onChanged:{addListener(){},removeListener(){}}}};
   window.release=()=>{window.held.splice(0).forEach(f=>f());};
   window.enter=(id)=>{document.getElementById(id).dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));};
   window.type=(id,value)=>{const e=document.getElementById(id);e.focus();e.value=value;e.setSelectionRange(value.length,value.length);e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));};
   window.snapshot=()=>({a:document.getElementById('a').value,b:document.getElementById('b').value,active:document.activeElement?.id,usage:window.receipts.filter(x=>x.type==='PROMPTS_RECORD_USAGE'),text:[...document.querySelectorAll('*')].filter(e=>e.shadowRoot).map(e=>e.shadowRoot.textContent).join('\n'),held:window.held.length});
  });
  await page.addScriptTag({content:script});
  await page.waitForFunction(()=>window.held.length===1);
  if(mode==='ready-control')await page.evaluate(()=>window.release());
  await page.evaluate(()=>window.type('a',';;alpha'));
  if(mode==='ready-control')await page.waitForFunction(()=>[...document.querySelectorAll('*')].some(e=>e.shadowRoot?.textContent.includes('Synthetic alpha')));
  const before=await page.evaluate(()=>window.snapshot());
  await page.evaluate(()=>window.enter('a'));
  if(mode==='pending-switch')await page.evaluate(()=>window.type('b',';;bravo'));
  const pending=await page.evaluate(()=>window.snapshot());
  if(mode!=='ready-control')await page.evaluate(()=>window.release());
  await page.waitForFunction(()=>window.receipts.some(x=>x.type==='PROMPTS_RECORD_USAGE'));
  const after=await page.evaluate(()=>window.snapshot());
  output.results.push({mode,before,pending,after,messages:await page.evaluate(()=>window.receipts)});
  await page.close();
 }
} catch(e){output.error=String(e.stack??e);} finally {
 await context?.close();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true});output.profileRemoved=true;output.serverClosed=true;
}
await writeFile(process.argv[4],JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify(output,null,2));
