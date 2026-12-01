import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as equal} from 'node:util';
const {chromium}=await import(pathToFileURL(path.resolve('node_modules/playwright-core/index.mjs')));
const [dist,output,revision]=process.argv.slice(2);
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'pd-independent-bulk036-'));
const results=[];let context;
const key='promptdeck:last-pre-import-backup',actionName='Delete all library prompts';
const clean='Delete every prompt and version in the current library?';
const dirty='Delete every prompt and version in the current library and discard this tab’s draft?';
try{
  context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath(),viewport:{width:1280,height:900},args:[`--disable-extensions-except=${dist}`,`--load-extension=${dist}`]});
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  const url=`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  async function manager(){const p=await context.newPage();p.setDefaultTimeout(5000);await p.goto(url);await p.getByLabel('New prompt',{exact:true}).waitFor();return p;}
  const page=await manager();await page.getByLabel('Prompt title',{exact:true}).waitFor();
  const send=async(p,message)=>{const response=await p.evaluate(m=>(window.bulkIndependent?.native??chrome.runtime.sendMessage.bind(chrome.runtime))(m),message);if(!response.ok)throw Error(JSON.stringify(response));return response.data;};
  const initial={prompts:await send(page,{type:'PROMPTS_LIST'}),settings:await send(page,{type:'SETTINGS_GET'})},seed=initial.prompts[0];
  const prompt=id=>({...seed,id,title:'Bulk '+id,command:'/'+id,aliases:[],tags:[],variants:[],variables:{},body:'Saved '+id,defaultVersionId:'v1',versions:[{...seed.versions[0],id:'v1',promptId:id,content:'Saved '+id,isDefault:true}],usageCount:0,useCount:0,hostUseStats:{}});
  const a=prompt('independent-a'),c=prompt('independent-c'),settings={...initial.settings,theme:'dark',trigger:'##'};
  const raw=' \n'+JSON.stringify({kind:'promptdeck.backup',schemaVersion:1,appVersion:'0.1.0',exportedAt:'2026-01-01T00:00:00.000Z',data:{prompts:[a],settings}},null,2)+'\n ';
  const title=p=>p.getByLabel('Prompt title',{exact:true}),body=p=>p.getByLabel('Prompt content',{exact:true}),button=p=>p.getByRole('button',{name:actionName,exact:true});
  async function fields(p){if(!await title(p).count())return null;return {title:await title(p).inputValue(),body:await body(p).inputValue(),command:await p.getByLabel('Command',{exact:true}).inputValue(),aliases:await p.getByLabel('Aliases',{exact:true}).inputValue(),note:await p.getByLabel('Changelog',{exact:true}).inputValue()};}
  async function state(){return {prompts:await send(page,{type:'PROMPTS_LIST'}),settings:await send(page,{type:'SETTINGS_GET'}),copy:await page.evaluate(async key=>(await chrome.storage.local.get(key))[key],key)};}
  async function select(p,item){await p.getByRole('button',{name:`${item.title} ${item.command}`,exact:true}).click();await p.waitForFunction(t=>document.querySelector('[aria-label="Prompt title"]')?.value===t,item.title);}
  async function prepare(){await send(page,{type:'PROMPTS_REPLACE_ALL',prompts:[a,c]});await send(page,{type:'SETTINGS_SAVE',settings});await page.evaluate(({key,raw})=>chrome.storage.local.set({[key]:raw}),{key,raw});await page.reload();await select(page,a);}
  async function stage(p,name){await p.getByLabel('New prompt',{exact:true}).click();await p.waitForFunction(()=>/^\/?new-prompt/.test(document.querySelector('[aria-label="Command"]')?.value??'')&&document.querySelector('[aria-label="Prompt content"]')?.value==='');await title(p).fill(name);await body(p).fill('Unsaved '+name);}
  async function confirm(p,accept=true){const pending=p.waitForEvent('dialog');const click=button(p).click();const dialog=await pending;const observed={message:dialog.message(),type:dialog.type(),accept};await(accept?dialog.accept():dialog.dismiss());await click;return observed;}
  async function arm(mode){await page.evaluate(mode=>{
    const native=chrome.runtime.sendMessage.bind(chrome.runtime);const probe=window.bulkIndependent={native,requests:[],response:null,release:null,deliver:null,nativeError:null};
    chrome.runtime.sendMessage=(message,...args)=>{
      if(message.type!=='PROMPTS_REPLACE_ALL'||message.prompts.length!==0)return native(message,...args);
      probe.requests.push(structuredClone(message));const callback=args.at(-1);if(typeof callback!=='function')throw Error('Observer requires the manager callback transport');
      if(mode==='before'){probe.release=()=>native(message,...args);return;}
      return native(message,response=>{probe.response=structuredClone(response);probe.nativeError=chrome.runtime.lastError?.message??null;probe.deliver=()=>{
        if(mode!=='lost'){callback(response);return;}
        const prior=Object.getOwnPropertyDescriptor(chrome.runtime,'lastError');Object.defineProperty(chrome.runtime,'lastError',{configurable:true,get:()=>({message:'The message port closed before a response was received.'})});
        try{callback(undefined);}finally{if(prior)Object.defineProperty(chrome.runtime,'lastError',prior);else delete chrome.runtime.lastError;}
      };});
    };
  },mode);}
  const probe=()=>page.evaluate(()=>({requests:window.bulkIndependent.requests,response:window.bulkIndependent.response,nativeError:window.bulkIndependent.nativeError}));
  const feedback=async()=>{
    const nodes=page.getByRole('alert').or(page.getByRole('status'));const observed=[];
    for(const node of await nodes.all()){const box=await node.boundingBox(),text=await node.innerText();if(box&&box.y>=0&&box.y+box.height<=900&&box.x>=0&&box.x+box.width<=1280)observed.push(text);}
    return {visible:observed,text:await page.locator('body').innerText()};
  };
  const record=(name,passed,observed)=>results.push({name,passed:Boolean(passed),observed});

  await prepare();const peer=await manager();await select(peer,a);await body(peer).fill('Saved mutation while confirm open');await peer.getByLabel('Minor edit without version',{exact:true}).check();await arm('before');
  let pending=page.waitForEvent('dialog'),click=button(page).click(),dialog=await pending;const modalMessage=dialog.message();let modalLimit=null;
  try{await peer.getByRole('button',{name:'Save',exact:true}).click({timeout:2000});await peer.getByText('Saved locally',{exact:true}).first().waitFor({timeout:2000});}catch(error){modalLimit=String(error);}
  await dialog.accept();await click;await page.waitForFunction(()=>typeof window.bulkIndependent.release==='function');
  if(modalLimit){await page.evaluate(()=>window.bulkIndependent.release());await page.waitForTimeout(300);record('Saved mutation during open native confirmation',false,{infrastructureLimitation:modalLimit,modalMessage});}
  else{const before=await state();await page.evaluate(()=>window.bulkIndependent.release());await page.waitForTimeout(450);const p=await probe(),f=await feedback();record('Saved mutation during open native confirmation',modalMessage===clean&&equal(before,await state())&&p.requests.length===1&&Array.isArray(p.requests[0].expectedPrompts)&&f.visible.some(t=>/library.*changed|changed.*library/i.test(t)&&/review|again|confirm/i.test(t)&&!/import preview/i.test(t)),{before,after:await state(),probe:p,feedback:f});}
  await peer.close();

  await prepare();await arm('before');let message=await confirm(page);await page.waitForFunction(()=>typeof window.bulkIndependent.release==='function');const remover=await manager();await select(remover,c);remover.once('dialog',d=>d.accept());await remover.getByRole('button',{name:'Delete',exact:true}).click();await remover.waitForTimeout(150);await remover.close();let before=await state();await page.evaluate(()=>window.bulkIndependent.release());await page.waitForTimeout(450);let p=await probe(),f=await feedback();
  record('Intervening sibling deletion rejects exact confirmed set',message.message===clean&&equal(before,await state())&&p.requests.length===1&&Array.isArray(p.requests[0].expectedPrompts)&&f.visible.some(t=>/library.*changed|changed.*library/i.test(t)&&/review|again|confirm/i.test(t)&&!/import preview/i.test(t)),{before,after:await state(),probe:p,feedback:f});

  const ownership=[];
  for(const condition of ['same-id-metadata','different-stage']){
    await prepare();await page.getByLabel('Aliases',{exact:true}).fill('/approved-alias');await page.getByLabel('Changelog',{exact:true}).fill('Approved note');await arm('before');message=await confirm(page);await page.waitForFunction(()=>typeof window.bulkIndependent.release==='function');
    if(condition==='same-id-metadata'){await page.getByLabel('Aliases',{exact:true}).fill('/later-alias');await page.getByLabel('Changelog',{exact:true}).fill('Later note');}else await stage(page,'Different later stage');
    const later=await fields(page);await page.evaluate(()=>window.bulkIndependent.release());await page.waitForTimeout(450);const after=await state(),observed=await fields(page),p=await probe();ownership.push({condition,passed:message.message===dirty&&equal(later,observed)&&after.prompts.length===0&&equal(after.settings,settings)&&after.copy===raw&&p.requests.length===1,later,observed,after,probe:p});
  }
  record('Later metadata on same ID and different stage survive',ownership.every(x=>x.passed),ownership);

  const authorized=[];
  for(const kind of ['saved','staged']){
    await prepare();if(kind==='staged')await stage(page,'Approved staged draft');else await page.getByLabel('Aliases',{exact:true}).fill('/approved-alias');
    await page.getByLabel('Changelog',{exact:true}).fill('Approved note');await arm('before');message=await confirm(page);await page.waitForFunction(()=>typeof window.bulkIndependent.release==='function');const approved=await fields(page);await page.evaluate(()=>window.bulkIndependent.release());await page.waitForTimeout(450);const after=await state(),p=await probe();authorized.push({kind,passed:message.message===dirty&&after.prompts.length===0&&await fields(page)===null&&equal(after.settings,settings)&&after.copy===raw&&p.requests.length===1,approved,after,probe:p});
  }
  record('Unchanged authorized saved and staged drafts clear',authorized.every(x=>x.passed),authorized);

  for(const mode of ['notification','lost']){
    await prepare();
    if(mode==='notification')await worker.evaluate(()=>{const native=chrome.storage.local.set.bind(chrome.storage.local);globalThis.notificationFaults=0;chrome.storage.local.set=(items,...args)=>{if(items['promptdeck.state']?.reason==='import'){chrome.storage.local.set=native;globalThis.notificationFaults++;return Promise.reject(new Error('Controlled post-commit notification failure'));}return native(items,...args);};});
    await arm(mode==='lost'?'lost':'after');message=await confirm(page);await page.waitForFunction(()=>typeof window.bulkIndependent.deliver==='function');const committed=await state(),nativeReply=await probe();
    const writer=await manager();await stage(writer,mode==='lost'?'After lost reply':'After notification failure');await writer.getByRole('button',{name:'Save',exact:true}).click();await writer.getByText('Saved locally',{exact:true}).first().waitFor();await writer.close();
    before=await state();await page.evaluate(()=>window.bulkIndependent.deliver());await page.waitForTimeout(500);p=await probe();f=await feedback();const unchanged=equal(before,await state()),hasB=before.prompts.length===1&&before.prompts[0].versions.some(v=>v.content.includes(mode==='lost'?'After lost reply':'After notification failure'));
    const meaning=mode==='lost'?f.visible.some(t=>/unconfirmed|could not.*confirm|cannot.*confirm/i.test(t)&&/check|review|reload|refresh/i.test(t)):f.visible.some(t=>/deleted|deletion.*committed|library.*cleared/i.test(t)&&/notification|refresh/i.test(t));
    const actualOutcome=mode==='lost'?nativeReply.response?.ok===true:nativeReply.response?.ok===false&&/imported|committed|notification/i.test(nativeReply.response?.error??'');
    record(mode==='lost'?'Actual commit with lost reply cannot replay over later saved record':'Known committed notification failure preserves later saved record',committed.prompts.length===0&&actualOutcome&&hasB&&unchanged&&p.requests.length===1&&Array.isArray(p.requests[0].expectedPrompts)&&equal(before.settings,settings)&&before.copy===raw&&meaning,{committed,nativeReply,before,after:await state(),probe:p,feedback:f,notificationFaults:mode==='notification'?await worker.evaluate(()=>globalThis.notificationFaults):null});
  }
  await fs.writeFile(output,JSON.stringify({kind:'synthetic independent bulk-delete ownership; injected failures explicitly identified',revision,dist,passed:results.filter(r=>r.passed).length,total:results.length,results},null,2)+'\n');
}catch(error){await fs.writeFile(output,JSON.stringify({kind:'incomplete independent observer run',revision,dist,results,error:String(error)},null,2)+'\n');throw error;}finally{await context?.close();await fs.rm(profile,{recursive:true,force:true});}
