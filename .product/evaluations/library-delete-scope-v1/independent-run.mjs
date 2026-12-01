import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';
const {chromium}=await import(pathToFileURL(path.resolve('node_modules/playwright-core/index.mjs')));
const [dist,output,revision]=process.argv.slice(2);
const actionName='Delete all library prompts';
const cleanConfirm='Delete every prompt and version in the current library?';
const dirtyConfirm='Delete every prompt and version in the current library and discard this tab’s draft?';
const key='promptdeck:last-pre-import-backup';
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'pd-independent-delete035-'));
const results=[];let context;
try{
  context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath(),acceptDownloads:true,viewport:{width:1280,height:900},args:[`--disable-extensions-except=${dist}`,`--load-extension=${dist}`]});
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  const page=await context.newPage();page.setDefaultTimeout(5000);await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await page.getByLabel('Prompt title',{exact:true}).waitFor();
  const send=async message=>{const reply=await page.evaluate(m=>chrome.runtime.sendMessage(m),message);if(!reply.ok)throw Error(JSON.stringify(reply));return reply.data;};
  const initial={prompts:await send({type:'PROMPTS_LIST'}),settings:await send({type:'SETTINGS_GET'})},seed=initial.prompts[0];
  const item=id=>({...seed,id,title:'Library '+id,command:'/'+id,aliases:[],tags:[],variables:{},variants:[],body:'Saved '+id,defaultVersionId:'v2',versions:['v1','v2'].map((version,i)=>({...seed.versions[0],id:version,promptId:id,content:(i?'Saved ':'Earlier ')+id,isDefault:i===1}))});
  const prompts=[item('delete-one'),item('delete-two')];
  const settings={...initial.settings,theme:'dark',trigger:'##',rememberVariableValues:false};
  const raw=' \n'+JSON.stringify({kind:'promptdeck.backup',schemaVersion:1,appVersion:'0.1.0',exportedAt:'2026-01-01T00:00:00.000Z',data:{prompts:[prompts[0]],settings}},null,2)+'\n ';
  const title=()=>page.getByLabel('Prompt title',{exact:true}),body=()=>page.getByLabel('Prompt content',{exact:true}),action=()=>page.getByRole('button',{name:actionName,exact:true});
  const fields=async()=>({title:await title().inputValue(),body:await body().inputValue(),aliases:await page.getByLabel('Aliases',{exact:true}).inputValue(),note:await page.getByLabel('Changelog',{exact:true}).inputValue()});
  async function meta(){return page.evaluate(()=>new Promise((resolve,reject)=>{const request=indexedDB.open('PromptDeckDB');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('meta','readonly'),read=tx.objectStore('meta').getAll();read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error);tx.oncomplete=()=>db.close();};}));}
  async function state(){return {prompts:await send({type:'PROMPTS_LIST'}),settings:await send({type:'SETTINGS_GET'}),copy:await page.evaluate(async key=>(await chrome.storage.local.get(key))[key]??null,key),meta:await meta()};}
  const dialogs=[];let accept=false;
  page.on('dialog',async dialog=>{dialogs.push({type:dialog.type(),message:dialog.message(),action:accept?'accept':'dismiss'});await(accept?dialog.accept():dialog.dismiss());});
  async function prepare(copy){await page.setViewportSize({width:1280,height:900});await send({type:'PROMPTS_REPLACE_ALL',prompts});await send({type:'SETTINGS_SAVE',settings});await page.evaluate(async({key,value})=>{if(value===null)await chrome.storage.local.remove(key);else await chrome.storage.local.set({[key]:value});},{key,value:copy?raw:null});await page.reload();await page.getByRole('button',{name:`${prompts[0].title} ${prompts[0].command}`,exact:true}).click();await page.waitForFunction(t=>document.querySelector('[aria-label="Prompt title"]')?.value===t,prompts[0].title);accept=false;}
  async function invoke(confirm){accept=confirm;const index=dialogs.length;await action().click();await page.waitForTimeout(250);return dialogs[index];}
  const record=(name,passed,observed)=>results.push({name,passed:Boolean(passed),observed});
  await prepare(false);let before=await state(),form=await fields(),canceled=await invoke(false),afterCancel=await state(),cancelForm=await fields(),confirmed=await invoke(true);let immediate=await state();await page.reload();await page.waitForTimeout(350);let reloaded=await state();
  record('Clean cancel and confirm name library-only scope',canceled?.message===cleanConfirm&&confirmed?.message===cleanConfirm&&equal(before,afterCancel)&&equal(form,cancelForm)&&immediate.prompts.length===0&&reloaded.prompts.length===0&&equal(before.settings,reloaded.settings)&&equal(before.meta,reloaded.meta)&&reloaded.copy===null&&await title().count()===0,{canceled,confirmed,before,afterCancel,immediate,reloaded});

  await prepare(true);await page.getByLabel('Aliases',{exact:true}).fill('/unsaved-alias');await page.getByLabel('Changelog',{exact:true}).fill('Unsaved metadata note');before=await state();form=await fields();canceled=await invoke(false);afterCancel=await state();cancelForm=await fields();confirmed=await invoke(true);immediate=await state();await page.reload();await page.waitForTimeout(350);reloaded=await state();
  const downloadWait=page.waitForEvent('download');await page.getByRole('button',{name:'Download pre-import backup',exact:true}).click();const downloaded=await downloadWait,bytes=await fs.readFile(await downloaded.path());
  record('Saved metadata-only dirty draft is disclosed and Cancel preserves it',canceled?.message===dirtyConfirm&&confirmed?.message===dirtyConfirm&&equal(before,afterCancel)&&equal(form,cancelForm)&&immediate.prompts.length===0&&reloaded.prompts.length===0&&equal(before.settings,reloaded.settings)&&equal(before.meta,reloaded.meta)&&reloaded.copy===raw&&bytes.equals(Buffer.from(raw))&&await title().count()===0,{canceled,confirmed,form,cancelForm,before,immediate,reloaded,downloadBytesBase64:bytes.toString('base64')});

  await prepare(true);await page.getByRole('button',{name:'New prompt',exact:true}).click();await page.waitForFunction(()=>/^\/?new-prompt/.test(document.querySelector('[aria-label="Command"]')?.value??'')&&document.querySelector('[aria-label="Prompt content"]')?.value==='');await body().fill('Unsaved staged-only body');before=await state();form=await fields();canceled=await invoke(false);afterCancel=await state();cancelForm=await fields();confirmed=await invoke(true);immediate=await state();const editorRemoved=await title().count()===0;await page.reload();await page.waitForTimeout(350);reloaded=await state();
  record('Staged dirty draft is disclosed without implying it was saved',before.prompts.length===2&&canceled?.message===dirtyConfirm&&confirmed?.message===dirtyConfirm&&equal(before,afterCancel)&&equal(form,cancelForm)&&immediate.prompts.length===0&&reloaded.prompts.length===0&&editorRemoved&&equal(before.settings,reloaded.settings)&&equal(before.meta,reloaded.meta)&&reloaded.copy===raw,{canceled,confirmed,form,cancelForm,before,immediate,reloaded,editorRemoved});

  await prepare(true);await body().fill('Narrow unsaved body');before=await state();form=await fields();await page.setViewportSize({width:390,height:844});const disclosure=page.getByRole('button',{name:'Workspace & backups',exact:true});await disclosure.focus();if(await disclosure.getAttribute('aria-expanded')!=='true')await page.keyboard.press('Enter');
  let reached=false;for(let i=0;i<35;i++){if(await action().evaluate(el=>document.activeElement===el)){reached=true;break;}await page.keyboard.press('Tab');}
  const box=await action().boundingBox(),index=dialogs.length;accept=false;if(reached)await page.keyboard.press('Enter');await page.waitForTimeout(200);
  record('390px keyboard action exposes truthful dirty Cancel',reached&&box&&box.x>=0&&box.y>=0&&box.x+box.width<=390&&box.y+box.height<=844&&dialogs[index]?.message===dirtyConfirm&&equal(before,await state())&&equal(form,await fields())&&await action().evaluate(el=>document.activeElement===el),{reached,box,dialog:dialogs[index],form,afterFields:await fields(),after:await state()});
  await fs.writeFile(output,JSON.stringify({kind:'synthetic independent scoped library deletion',revision,dist,passed:results.filter(r=>r.passed).length,total:results.length,results},null,2)+'\n');
}finally{await context?.close();await fs.rm(profile,{recursive:true,force:true});}
