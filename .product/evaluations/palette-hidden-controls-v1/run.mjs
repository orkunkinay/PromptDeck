import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [distArg,revision,output] = process.argv.slice(2);
if(!output)throw Error('Usage: run.mjs DIST REVISION OUTPUT_JSON');
const dist=resolve(distArg),here=dirname(fileURLToPath(import.meta.url));
const scenarioBytes=await readFile(resolve(here,'scenarios.json')),scenarios=JSON.parse(scenarioBytes),results=[];
const guardedContexts=new WeakMap();
const directory=await mkdtemp(resolve(tmpdir(),'pd-hidden-controls-'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const pause=ms=>new Promise(done=>setTimeout(done,ms));
const server=createServer((_request,response)=>{response.setHeader('Content-Type','text/html');response.end('<!doctype html><title>Fixed hidden controls host</title><label>Host draft<textarea aria-label="Host draft"></textarea></label><button id="after-host">After host</button>');});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let context;
try {
  context=await chromium.launchPersistentContext(resolve(directory,'profile'),{headless:true,executablePath:chromium.executablePath(),viewport:{width:1280,height:800},permissions:[],args:[`--disable-extensions-except=${dist}`,`--load-extension=${dist}`]});
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  const manager=await context.newPage();manager.setDefaultTimeout(5000);
  await manager.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await manager.getByLabel('Prompt title',{exact:true}).waitFor();
  const send=message=>manager.evaluate(async message=>{const r=await chrome.runtime.sendMessage(message);if(!r.ok)throw Error(r.error);return r.data;},message);
  const seed=(await send({type:'PROMPTS_LIST'}))[0],settings=await send({type:'SETTINGS_GET'}),date='2026-01-01T00:00:00.000Z';
  const labels=['alpha','beta','delta','epsilon','gamma'];
  const fixtures=labels.map(suffix=>({...seed,id:'fixed-hidden-'+suffix,command:'/common-'+suffix,title:'Common '+suffix+' note',aliases:[],tags:[],description:'Shared retrieval cue',variables:{},variants:[],body:suffix.toUpperCase()+'-EXACT',defaultVersionId:'v1',versions:[{...seed.versions[0],id:'v1',promptId:'fixed-hidden-'+suffix,content:suffix.toUpperCase()+'-EXACT',isDefault:true,createdAt:date}],usageCount:0,useCount:0,createdAt:date,updatedAt:date,hostUseStats:{}}));
  async function start(count,mode){
    await send({type:'PROMPTS_REPLACE_ALL',prompts:fixtures.slice(0,count)});
    await send({type:'SETTINGS_SAVE',settings:{...settings,trigger:';;',insertionMode:mode==='direct'?'prefer-direct':mode}});
    const page=await context.newPage();page.setDefaultTimeout(5000);
    await page.addInitScript(()=>{
      window.clipboardCalls=[];
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.clipboardCalls.push({method:'writeText',text});throw Error('Headless fixture denies clipboard');}}});
      const native=document.execCommand.bind(document);
      document.execCommand=(command,...args)=>{if(['copy','cut'].includes(command.toLowerCase())){window.clipboardCalls.push({method:'execCommand',command});return false;}return native(command,...args);};
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator('#promptdeck-root').waitFor({state:'attached'});await pause(150);
    const guardSession=await context.newCDPSession(page),executionContexts=[];
    guardSession.on('Runtime.executionContextCreated',event=>executionContexts.push(event.context));
    await guardSession.send('Runtime.enable');
    let extensionContext;
    const extensionId=new URL(worker.url()).host;
    for(const candidate of executionContexts){
      if(candidate.auxData?.isDefault)continue;
      const identity=await guardSession.send('Runtime.evaluate',{contextId:candidate.id,expression:`typeof chrome !== 'undefined' && chrome.runtime?.id === ${JSON.stringify(extensionId)}`,returnByValue:true});
      if(identity.result.value===true){extensionContext=candidate;break;}
    }
    if(!extensionContext)throw Error('No actual isolated extension context found for clipboard guard: '+JSON.stringify(executionContexts));
    const installed=await guardSession.send('Runtime.evaluate',{contextId:extensionContext.id,returnByValue:true,expression:`(()=>{
      window.pdClipboardCalls=[];
      window.pdOwnedClipboard={writeText:async text=>{window.pdClipboardCalls.push({method:'writeText',text});throw Error('Headless fixture denies clipboard');}};
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:window.pdOwnedClipboard});
      const native=document.execCommand.bind(document);
      window.pdOwnedExec=(command,...args)=>{if(['copy','cut'].includes(command.toLowerCase())){window.pdClipboardCalls.push({method:'execCommand',command});return false;}return native(command,...args);};
      document.execCommand=window.pdOwnedExec;
      return navigator.clipboard===window.pdOwnedClipboard&&document.execCommand===window.pdOwnedExec;
    })()`});
    if(installed.result.value!==true)throw Error('Actual isolated clipboard guard not installed');
    const guardedPreflight=await guardSession.send('Runtime.evaluate',{contextId:extensionContext.id,returnByValue:true,awaitPromise:true,expression:`(async()=>{
      let rejected=false;try{await navigator.clipboard.writeText('PREFLIGHT-ONLY');}catch{rejected=true;}
      const copied=document.execCommand('copy');const calls=window.pdClipboardCalls;window.pdClipboardCalls=[];
      return{rejected,copied,calls};
    })()`});
    if(!guardedPreflight.result.value?.rejected||guardedPreflight.result.value.copied!==false||guardedPreflight.result.value.calls.length!==2)throw Error('Actual isolated clipboard guard preflight failed');
    guardedContexts.set(page,{session:guardSession,contextId:extensionContext.id,identity:{origin:extensionContext.origin,name:extensionContext.name,auxData:extensionContext.auxData},preflight:guardedPreflight.result.value});
    const field=page.getByLabel('Host draft',{exact:true});await field.fill('BEFORE\n\nAFTER');await field.evaluate(e=>e.setSelectionRange(7,7));
    return {page,field,before:await send({type:'PROMPTS_LIST'})};
  }
  async function snapshot(page,label){
    const dom=await page.evaluate(()=>{
      const shadow=document.querySelector('#promptdeck-root').shadowRoot,root=shadow.querySelector('.pd-root'),menu=shadow.querySelector('.pd-menu'),ask=shadow.querySelector('.pd-ask'),field=document.querySelector('textarea');
      const item=element=>{const b=element.getBoundingClientRect();const hit=b.width>0&&b.height>0?shadow.elementFromPoint(b.x+b.width/2,b.y+b.height/2):null;return{tag:element.tagName,hidden:element.hidden,display:getComputedStyle(element).display,text:element.textContent,name:element.getAttribute('aria-label'),role:element.getAttribute('role'),selected:element.getAttribute('aria-selected'),rect:{x:b.x,y:b.y,width:b.width,height:b.height},clientRects:element.getClientRects().length,centerHit:hit===element||Boolean(hit&&element.contains(hit)),focused:shadow.activeElement===element};};
      return {root:item(root),menu:item(menu),ask:item(ask),actions:[...ask.querySelectorAll('button')].map(item),options:[...menu.querySelectorAll('[role="option"]')].map(item),title:shadow.querySelector('.pd-title').textContent,host:{focused:document.activeElement===field,value:field.value,selection:[field.selectionStart,field.selectionEnd,field.selectionDirection]},clipboardCalls:window.clipboardCalls};
    });
    const cdp=await context.newCDPSession(page);const ax=await cdp.send('Accessibility.getFullAXTree');await cdp.detach();
    const exposed=ax.nodes.filter(n=>!n.ignored).map(n=>({role:n.role?.value,name:n.name?.value,properties:n.properties}));
    const guard=guardedContexts.get(page);
    const guardCalls=await guard.session.send('Runtime.evaluate',{contextId:guard.contextId,expression:'window.pdClipboardCalls',returnByValue:true});
    return{label,dom,ax,isolatedClipboardGuard:{identity:guard.identity,preflight:guard.preflight,calls:guardCalls.result.value},accessibleOptions:exposed.filter(n=>n.role==='option'),accessibleActions:exposed.filter(n=>n.role==='button'&&['Insert selected prompt','Copy selected prompt'].includes(n.name))};
  }
  const noBox=item=>item.rect.width===0&&item.rect.height===0&&item.clientRects===0&&!item.centerHit;
  const hiddenOptions=s=>s.dom.options.filter(o=>o.hidden).every(noBox);
  const actionsHidden=s=>s.dom.ask.hidden&&noBox(s.dom.ask)&&s.dom.actions.every(noBox)&&s.accessibleActions.length===0;
  const optionsVisible=(s,count)=>s.accessibleOptions.length===count&&s.accessibleOptions.every(o=>Boolean(o.name))&&s.dom.options.filter(o=>!o.hidden).length===count&&s.dom.options.filter(o=>!o.hidden).every(o=>o.rect.width>0&&o.rect.height>0&&o.centerHit);
  for(const scenario of scenarios){
    const {page,field,before}=await start(scenario.count,scenario.mode);const observations=[],checks={};
    const closed=await snapshot(page,'initial-closed');observations.push(closed);
    checks.closedClean=closed.dom.root.hidden&&noBox(closed.dom.root)&&closed.accessibleOptions.length===0&&closed.accessibleActions.length===0;
    await page.keyboard.type(scenario.id==='no-match-escape-and-tab'?';;no-known-result':';;common');
    await page.locator('.pd-title').filter({hasText:scenario.id==='no-match-escape-and-tab'?'No matching prompt':'Common alpha note'}).waitFor();
    const collapsed=await snapshot(page,'open-collapsed');observations.push(collapsed);
    checks.directActionsHidden=actionsHidden(collapsed);
    checks.collapsedOptionsHidden=collapsed.dom.menu.hidden&&noBox(collapsed.dom.menu)&&hiddenOptions(collapsed)&&collapsed.accessibleOptions.length===0;
    if(scenario.id==='two-results-collapse-select-insert'||scenario.id==='full-five-results'){
      await page.keyboard.press('Control+ArrowDown');await page.locator('[role="listbox"]').waitFor({state:'visible'});
      const expanded=await snapshot(page,'expanded');observations.push(expanded);
      checks.onlyNamedRealOptions=optionsVisible(expanded,scenario.count);
      checks.unusedOptionsHidden=hiddenOptions(expanded);
      checks.expandedActionsHidden=actionsHidden(expanded);
      checks.hostFocusExpanded=expanded.dom.host.focused;
      if(scenario.count===2){
        await page.locator('.pd-pill-main').click();
        const recollapsed=await snapshot(page,'explicitly-collapsed');observations.push(recollapsed);
        checks.collapseClean=recollapsed.dom.menu.hidden&&noBox(recollapsed.dom.menu)&&hiddenOptions(recollapsed)&&recollapsed.accessibleOptions.length===0&&recollapsed.dom.host.focused;
        await page.keyboard.press('Control+ArrowDown');await page.keyboard.press('ArrowDown');await page.locator('.pd-title').filter({hasText:'Common beta note'}).waitFor();
        const selected=await snapshot(page,'second-selected');observations.push(selected);
        checks.selectedStateExact=selected.dom.options.filter(o=>o.selected==='true').length===1&&selected.dom.options.find(o=>o.selected==='true').name.startsWith('Common beta note,')&&selected.dom.host.focused;
        await page.keyboard.press('Enter');await page.waitForFunction(()=>document.querySelector('textarea').value==='BEFORE\nBETA-EXACT\nAFTER');await page.locator('.pd-root').waitFor({state:'hidden'});
        const inserted=await snapshot(page,'after-insert');observations.push(inserted);
        checks.exactInsert=inserted.dom.host.focused&&inserted.dom.host.value==='BEFORE\nBETA-EXACT\nAFTER'&&inserted.dom.host.selection[0]===17&&inserted.dom.host.selection[1]===17;
        checks.insertClosesControls=inserted.dom.root.hidden&&noBox(inserted.dom.root)&&inserted.accessibleOptions.length===0&&inserted.accessibleActions.length===0;
      }else{
        await page.keyboard.press('Escape');const dismissed=await snapshot(page,'full-list-escape');observations.push(dismissed);
        checks.escapeFocus= dismissed.dom.root.hidden&&dismissed.dom.host.focused&&dismissed.accessibleOptions.length===0;
      }
    }else if(scenario.id==='ask-pending-insert-cleanup'){
      const beforeValue=await field.inputValue();await page.keyboard.press('Enter');
      await page.waitForFunction(()=>document.querySelector('#promptdeck-root').shadowRoot.querySelector('.pd-ask').hidden===false);
      const pending=await snapshot(page,'genuine-ask-pending');observations.push(pending);
      checks.pendingActionsExposed=!pending.dom.ask.hidden&&pending.dom.ask.rect.width>0&&pending.dom.ask.rect.height>0&&pending.dom.actions.length===2&&pending.dom.actions.every(a=>a.rect.width>0&&a.rect.height>0&&a.centerHit)&&pending.accessibleActions.length===2;
      checks.pendingNoInsert=pending.dom.host.value===beforeValue&&pending.dom.host.focused;
      await page.getByRole('button',{name:'Insert selected prompt',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('textarea').value==='BEFORE\nALPHA-EXACT\nAFTER');await page.locator('.pd-root').waitFor({state:'hidden'});
      const inserted=await snapshot(page,'ask-inserted');observations.push(inserted);
      checks.exactAskInsert=inserted.dom.host.focused&&inserted.dom.host.value==='BEFORE\nALPHA-EXACT\nAFTER'&&inserted.dom.host.selection[0]===18&&inserted.dom.host.selection[1]===18;
      checks.askCleanup=inserted.dom.root.hidden&&noBox(inserted.dom.root)&&inserted.accessibleActions.length===0&&inserted.accessibleOptions.length===0;
    }else{
      const beforeValue=await field.inputValue();await page.keyboard.press('Enter');
      const missed=await snapshot(page,'miss-enter');observations.push(missed);
      checks.missEnterExact=missed.dom.host.focused&&missed.dom.host.value===beforeValue&&missed.accessibleOptions.length===0&&hiddenOptions(missed)&&actionsHidden(missed);
      await page.keyboard.press('Escape');const escaped=await snapshot(page,'miss-escaped');observations.push(escaped);
      checks.missEscapeFocus=escaped.dom.root.hidden&&escaped.dom.host.focused&&escaped.dom.host.value===beforeValue;
      await field.fill('BEFORE\n\nAFTER');await field.evaluate(e=>e.setSelectionRange(7,7));await page.keyboard.type(';;no-known-result');await page.locator('.pd-title').filter({hasText:'No matching prompt'}).waitFor();
      const beforeTab=await field.inputValue();await page.keyboard.press('Tab');
      checks.missTabLeaves=await page.evaluate(()=>document.activeElement.id==='after-host')&&(await field.inputValue())===beforeTab;
    }
    await pause(100);const after=await send({type:'PROMPTS_LIST'});
    if(scenario.id==='two-results-collapse-select-insert')checks.usageOnce=after.find(p=>p.id==='fixed-hidden-beta').usageCount===1&&after.find(p=>p.id==='fixed-hidden-alpha').usageCount===0;
    else if(scenario.mode==='ask')checks.usageOnce=after.find(p=>p.id==='fixed-hidden-alpha').usageCount===1&&after.find(p=>p.id==='fixed-hidden-beta').usageCount===0;
    else checks.savedRecordsExact=isDeepStrictEqual(before,after);
    const guard=guardedContexts.get(page);const finalGuard=await guard.session.send('Runtime.evaluate',{contextId:guard.contextId,expression:'window.pdClipboardCalls',returnByValue:true});
    checks.clipboardNeverCalled=(await page.evaluate(()=>window.clipboardCalls)).length===0&&Array.isArray(finalGuard.result.value)&&finalGuard.result.value.length===0;
    const record={id:scenario.id,observations,before,after,checks,pass:Object.values(checks).every(Boolean)};results.push(record);await guard.session.detach();await page.close();
    await writeFile(output,JSON.stringify({revision,incomplete:true,results},null,2)+'\n');
  }
  const paths=['manifest.json','background/index.js','content/index.js'];const artifacts=await Promise.all(paths.map(async path=>({path,sha256:hash(await readFile(resolve(dist,path)))})));
  const report={evidenceType:'synthetic actual packaged headless Chromium DOM and AX hidden controls',revision,dist,browser:context.browser()?.version(),headless:true,grantedPermissions:[],runnerSha256:hash(await readFile(fileURLToPath(import.meta.url))),scenarioSha256:hash(scenarioBytes),artifacts,passed:results.filter(r=>r.pass).length,total:results.length,results};
  await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,total:report.total,results:results.map(r=>({id:r.id,checks:r.checks}))}));
}finally{await context?.close();await new Promise(done=>server.close(done));await rm(directory,{recursive:true,force:true});}
