import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
const { chromium } = await import(pathToFileURL(path.resolve('node_modules/playwright-core/index.mjs')));
const [dist, output, revision] = process.argv.slice(2);
const key='promptdeck:last-pre-import-backup', name='Download pre-import backup';
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'pd-independent-preimport034-'));
const results=[];let context;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
try{
  context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath(),acceptDownloads:true,viewport:{width:1280,height:900},args:[`--disable-extensions-except=${dist}`,`--load-extension=${dist}`]});
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  const url=`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  async function manager(holdPresence=false){
    const p=await context.newPage();p.setDefaultTimeout(5000);
    await p.addInitScript(({key,holdPresence})=>{
      const get=chrome.storage.local.get.bind(chrome.storage.local),bytes=chrome.storage.local.getBytesInUse.bind(chrome.storage.local),set=chrome.storage.local.set.bind(chrome.storage.local),remove=chrome.storage.local.remove.bind(chrome.storage.local),send=chrome.runtime.sendMessage.bind(chrome.runtime);
      const includes=q=>q==null||q===key||Array.isArray(q)&&q.includes(key)||typeof q==='object'&&Object.hasOwn(q,key);
      const probe=window.recoveryProbe={get,set,remove,send,reads:[],sizes:[],messages:[],writes:[],holdRead:false,holdPresence,releaseRead:null,releasePresence:null,presenceCaptured:null};
      chrome.storage.local.get=(q,...args)=>{
        if(includes(q)){
          probe.reads.push(q??null);
          if(probe.holdRead){probe.holdRead=false;const callback=typeof args.at(-1)==='function'?args.at(-1):null;
            if(callback){probe.releaseRead=()=>get(q,...args);return;}
            return new Promise(resolve=>{probe.releaseRead=()=>resolve(get(q,...args));});
          }
        }
        return get(q,...args);
      };
      chrome.storage.local.getBytesInUse=(q,...args)=>{
        if(includes(q)){
          probe.sizes.push(q??null);
          if(probe.holdPresence){probe.holdPresence=false;const callback=typeof args.at(-1)==='function'?args.at(-1):null;
            const pending=new Promise(resolve=>{bytes(q).then(value=>{probe.presenceCaptured=value;probe.releasePresence=()=>resolve(value);});});
            if(callback){pending.then(callback);return;}return pending;
          }
        }
        return bytes(q,...args);
      };
      chrome.runtime.sendMessage=(message,...args)=>{probe.messages.push(message.type);if(['PROMPTS_SAVE','PROMPTS_DELETE','PROMPTS_REPLACE_ALL','SETTINGS_SAVE'].includes(message.type))probe.writes.push(message.type);return send(message,...args);};
    },{key,holdPresence});
    await p.goto(url);await p.getByLabel('Prompt title',{exact:true}).waitFor();return p;
  }
  const page=await manager();const downloads=[];page.on('download',d=>downloads.push(d));
  const send=async message=>{const r=await page.evaluate(m=>window.recoveryProbe.send(m),message);if(!r.ok)throw Error(JSON.stringify(r));return r.data;};
  const state=async()=>({prompts:await send({type:'PROMPTS_LIST'}),settings:await send({type:'SETTINGS_GET'})});
  const slot=()=>page.evaluate(async key=>(await window.recoveryProbe.get(key))[key],key);
  const setSlot=value=>page.evaluate(({key,value})=>window.recoveryProbe.set({[key]:value}),{key,value});
  const removeSlot=()=>page.evaluate(key=>window.recoveryProbe.remove(key),key);
  const action=(p=page)=>p.getByRole('button',{name,exact:true});
  const metrics=(p=page)=>p.evaluate(()=>({reads:window.recoveryProbe.reads,sizes:window.recoveryProbe.sizes,messages:window.recoveryProbe.messages,writes:window.recoveryProbe.writes}));
  const record=(name,passed,observed)=>results.push({name,passed:Boolean(passed),observed});
  async function collect(start){const files=[];for(const d of downloads.slice(start)){const bytes=await fs.readFile(await d.path());files.push({filename:d.suggestedFilename(),bytesBase64:bytes.toString('base64'),sha256:hash(bytes)});}return files;}
  async function download(){const start=downloads.length;if(await action().count())await action().click();await page.waitForTimeout(350);return collect(start);}
  const initial=await state(),seed=initial.prompts[0],stamp='2026-01-01T00:00:00.000Z';
  const prompt=(id,body)=>({...seed,id,title:'Synthetic '+id,command:'/'+id,aliases:[],tags:[],body,variables:{},variants:[],defaultVersionId:'v1',versions:[{...seed.versions[0],id:'v1',promptId:id,content:body,isDefault:true}],usageCount:0,useCount:0,hostUseStats:{}});
  const a=prompt('recovery-a','A Ω 🧪\ntrailing \t\n'),b=prompt('recovery-b','B stays saved');
  const settingsA={...initial.settings,theme:'dark',trigger:';;'},settingsB={...initial.settings,theme:'light',trigger:'!!'};
  const envelope={kind:'promptdeck.backup',schemaVersion:1,appVersion:'0.1.0',exportedAt:stamp,data:{prompts:[a],settings:settingsA}};
  const raw=' \n'+JSON.stringify(envelope,null,3)+'\n\t ';
  await send({type:'PROMPTS_REPLACE_ALL',prompts:[b]});await send({type:'SETTINGS_SAVE',settings:settingsB});
  const large={...envelope,data:{...envelope.data,prompts:[prompt('large-a','Ω'.repeat(200000))]}};
  await setSlot(JSON.stringify(large));await page.reload();await page.getByLabel('Prompt title',{exact:true}).waitFor();await page.waitForTimeout(300);
  let m=await metrics();record('Large existing slot startup uses presence only',await action().count()===1&&m.reads.length===0&&m.sizes.length>0,{metrics:m,storedUtf8Bytes:Buffer.byteLength(JSON.stringify(large))});
  await setSlot(raw);await page.waitForTimeout(150);let before=await state(),beforeSlot=await slot(),beforeMetrics=await metrics(),files=await download();
  record('Noncanonical UTF8 exact download is read-only',files.length===1&&Buffer.from(files[0].bytesBase64,'base64').equals(Buffer.from(raw))&&/pre.import/i.test(files[0].filename)&&equal(before,await state())&&beforeSlot===await slot()&&(await metrics()).writes.length===beforeMetrics.writes.length,{files,before,after:await state(),slotSha256:hash(Buffer.from(await slot()))});
  const legacy='\n '+JSON.stringify({...envelope,schemaVersion:0},null,2)+' \n';await setSlot(legacy);await page.waitForTimeout(100);files=await download();
  record('Supported legacy envelope preserves original bytes',files.length===1&&Buffer.from(files[0].bytesBase64,'base64').equals(Buffer.from(legacy))&&await slot()===legacy,{files,slotUnchanged:await slot()===legacy});
  await removeSlot();const staleCreation=await manager(true);await staleCreation.waitForFunction(()=>typeof window.recoveryProbe.releasePresence==='function');
  const capturedAbsent=await staleCreation.evaluate(()=>window.recoveryProbe.presenceCaptured);await setSlot(raw);await staleCreation.waitForTimeout(250);await staleCreation.evaluate(()=>window.recoveryProbe.releasePresence());await staleCreation.waitForTimeout(200);
  const creationVisible=await action(staleCreation).count()===1;
  await staleCreation.close();const staleRemoval=await manager(true);await staleRemoval.waitForFunction(()=>typeof window.recoveryProbe.releasePresence==='function');
  const capturedPresent=await staleRemoval.evaluate(()=>window.recoveryProbe.presenceCaptured);await removeSlot();await staleRemoval.waitForTimeout(250);await staleRemoval.evaluate(()=>window.recoveryProbe.releasePresence());await staleRemoval.waitForTimeout(200);
  const removalHidden=await action(staleRemoval).count()===0;const removalMetrics=await metrics(staleRemoval);await staleRemoval.close();
  record('Late startup presence cannot override newer storage change',capturedAbsent===0&&capturedPresent>0&&creationVisible&&removalHidden&&removalMetrics.reads.length===0,{capturedAbsent,capturedPresent,creationVisible,removalHidden,removalMetrics});
  await setSlot(raw);await page.waitForTimeout(200);await page.evaluate(()=>window.recoveryProbe.holdRead=true);let start=downloads.length;
  if(await action().count())await action().click();await page.waitForFunction(()=>typeof window.recoveryProbe.releaseRead==='function');await removeSlot();await page.evaluate(()=>window.recoveryProbe.releaseRead());await page.waitForTimeout(350);
  let alerts=await page.getByRole('alert').allTextContents();record('Removed during activation produces no file and actionable alert',downloads.length===start&&alerts.some(t=>/backup/i.test(t)&&/import|retry|try|download/i.test(t))&&await slot()===undefined,{files:await collect(start),alerts});
  const invalid=[];for(const value of ['not JSON',{unexpected:true},JSON.stringify({...envelope,schemaVersion:999})]){
    await setSlot(value);await page.waitForTimeout(150);start=downloads.length;before=await state();const available=await action().count()===1;const readsBefore=(await metrics()).reads.length;if(available)await action().click();await page.waitForTimeout(250);alerts=await page.getByRole('alert').allTextContents();
    invalid.push({available,activationReads:(await metrics()).reads.length-readsBefore,noFile:downloads.length===start,slotUnchanged:equal(await slot(),value),stateUnchanged:equal(before,await state()),alerts});
  }
  record('Invalid and unsupported slots create no file or mutation',invalid.every(x=>x.available&&x.activationReads===1&&x.noFile&&x.slotUnchanged&&x.stateUnchanged&&x.alerts.some(t=>/backup/i.test(t)&&/import|retry|try|download/i.test(t))),invalid);
  await setSlot(raw);await page.waitForTimeout(150);files=await download();
  const recoveryBytes=files.length?Buffer.from(files[0].bytesBase64,'base64'):Buffer.from(raw);
  await page.locator('input[type=file]').setInputFiles({name:'downloaded-pre-import-A.json',mimeType:'application/json',buffer:recoveryBytes});
  let dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:/Replace all local data/}).click();const confirmationRequired=await dialog.getByRole('button',{name:'Apply import',exact:true}).isDisabled();
  before=await state();await dialog.getByRole('button',{name:'Cancel',exact:true}).last().click();const cancelUnchanged=equal(before,await state());
  await page.locator('input[type=file]').setInputFiles({name:'downloaded-pre-import-A.json',mimeType:'application/json',buffer:recoveryBytes});dialog=page.getByRole('dialog');await dialog.getByRole('button',{name:/Replace all local data/}).click();await dialog.getByPlaceholder('REPLACE').fill('REPLACE');await dialog.getByRole('button',{name:'Apply import',exact:true}).click();await page.getByText(/Import complete/).first().waitFor();
  const restored=await state(),retainedB=JSON.parse(await slot());record('Explicit reimport restores A through existing confirmation',files.length===1&&confirmationRequired&&cancelUnchanged&&equal(restored.prompts,[a])&&equal(restored.settings,settingsA)&&equal(retainedB.data.prompts,[b])&&equal(retainedB.data.settings,settingsB),{confirmationRequired,cancelUnchanged,restored,retainedB});
  await setSlot(raw);await page.setViewportSize({width:390,height:844});const disclosure=page.getByRole('button',{name:'Workspace & backups',exact:true});await disclosure.focus();if(await disclosure.getAttribute('aria-expanded')!=='true')await page.keyboard.press('Enter');
  let reached=false;for(let i=0;i<35;i++){if(await action().evaluate(el=>document.activeElement===el)){reached=true;break;}await page.keyboard.press('Tab');}
  const box=await action().boundingBox();start=downloads.length;if(reached)await page.keyboard.press('Enter');await page.waitForTimeout(350);files=await collect(start);
  await setSlot('invalid narrow backup');await page.waitForTimeout(100);start=downloads.length;await action().focus();await page.keyboard.press('Enter');await page.waitForTimeout(250);
  const alert=page.getByRole('alert').last(),alertBox=await alert.count()?await alert.boundingBox():null;
  const alertText=await alert.count()?await alert.textContent():'';
  record('390px keyboard discovery, exact download and visible failure',reached&&box&&box.x>=0&&box.y>=0&&box.x+box.width<=390&&box.y+box.height<=844&&files.length===1&&Buffer.from(files[0].bytesBase64,'base64').equals(Buffer.from(raw))&&downloads.length===start&&alertBox&&alertBox.x>=0&&alertBox.y>=0&&alertBox.x+alertBox.width<=390&&alertBox.y+alertBox.height<=844&&/backup/i.test(alertText),{reached,box,files,alertBox,alertText,noInvalidFile:downloads.length===start});
  await fs.writeFile(output,JSON.stringify({kind:'synthetic independent pre-import download checks',revision,dist,passed:results.filter(r=>r.passed).length,total:results.length,results},null,2)+'\n');
}finally{await context?.close();await fs.rm(profile,{recursive:true,force:true});}
