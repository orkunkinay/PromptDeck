import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
const [dist,revision,output]=process.argv.slice(2), script=await readFile(resolve(dist,'content/index.js'),'utf8');
const criteria=JSON.parse(await readFile(new URL('./criteria.json',import.meta.url))), hash=x=>createHash('sha256').update(x).digest('hex');
const profile=await mkdtemp(resolve(tmpdir(),'pd-status-independent-'));
const server=createServer((_q,r)=>{r.setHeader('Content-Type','text/html');r.end('<!doctype html><title>Independent status holdout</title><style>body{background:#171b22;color:#eee}#draft{margin-top:160px;border:1px solid #ccc;min-height:80px;padding:8px}</style><div id="draft" contenteditable="true" role="textbox" aria-label="Owned draft"></div><button id="next">Next owned control</button>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const report={revision,dist,contentSha256:hash(script),criteriaSha256:hash(JSON.stringify(criteria)),runnerSha256:hash(await readFile(new URL(import.meta.url))),evidenceType:'separate illustrative replay, not primary acceptance run; synthetic headless dark375 contenteditable with unchanged production bundle and explicit callback runtime mock',results:[]};
let context;
try{
 context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:chromium.executablePath(),permissions:[],viewport:{width:375,height:667},colorScheme:'dark'});report.browser=context.browser()?.version();
 for(const mode of ['safe-error-same-command-enter-retry']){
  const page=await context.newPage(),cdp=await context.newCDPSession(page), group={id:mode,states:[],checks:{},errors:[]};report.results.push(group);page.on('pageerror',e=>group.errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(({fixture,ask})=>{
   const stamp='2026-01-01T00:00:00.000Z';window.fixture={id:'cedar-status',title:fixture.title,command:fixture.command,aliases:[],tags:[],description:'',body:fixture.body,defaultVersionId:'v1',versions:[{id:'v1',promptId:'cedar-status',content:fixture.body,createdAt:stamp,isDefault:true}],variants:[],variables:{},createdAt:stamp,updatedAt:stamp,usageCount:0};
   window.privateFixture=fixture;window.messages=[];window.held=[];window.listeners=[];window.copies=0;window.hostEnters=0;
   const nativeExec=document.execCommand.bind(document),deny=()=>{window.copies++;throw Error('Clipboard disabled by isolated test')};Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>deny()}});document.execCommand=(command,...args)=>command==='copy'?deny():nativeExec(command,...args);
   window.guard=async()=>{let rejections=0;try{await navigator.clipboard.writeText('synthetic')}catch{rejections++}try{document.execCommand('copy')}catch{rejections++}const calls=window.copies;window.copies=0;return{rejections,calls}};
   window.chrome={runtime:{lastError:undefined,onMessage:{addListener(){},removeListener(){}},sendMessage(m,cb){window.messages.push(structuredClone(m));if(m.type==='PROMPTS_LIST')window.held.push(cb);else if(m.type==='SETTINGS_GET')cb({ok:true,data:{schemaVersion:1,theme:'dark',trigger:';;',insertionMode:ask?'ask':'prefer-direct',disabledHosts:[],favoritePromptIdsByHost:{},rememberVariableValues:true,telemetryEnabled:false}});else cb({ok:true});}},storage:{onChanged:{addListener(f){window.listeners.push(f)},removeListener(){}}}};
   window.type=value=>{const e=document.getElementById('draft');e.textContent=value;e.focus();const r=document.createRange();r.selectNodeContents(e);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));};
   window.reply=kind=>{const cb=window.held.shift();if(!cb)throw Error('No held list');cb(kind==='failure'?{ok:false,error:fixture.runtimeError}:{ok:true,data:kind==='empty'?[]:[window.fixture]});};
   window.refresh=()=>window.listeners.forEach(f=>f({'promptdeck.state':{oldValue:{},newValue:{}}},'local'));
   window.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.defaultPrevented&&e.target.id==='draft')window.hostEnters++});
  },{fixture:criteria.fixture,ask:mode==='failed-refresh-preserves-known-match-and-ask'});
  group.guard=await page.evaluate(()=>window.guard());if(group.guard.calls!==2||group.guard.rejections!==2)throw Error('Clipboard guard failed');
  await page.addScriptTag({content:script});await page.waitForFunction(()=>window.held.length===1);
  const initial=criteria.fixture.prefix+';;cedar', inserted=criteria.fixture.prefix+criteria.fixture.body;
  async function snap(label){
   const dom=await page.evaluate(()=>{const e=document.getElementById('draft'),s=document.querySelector('#promptdeck-root').shadowRoot,sel=getSelection(),offset=(n,v)=>{if(!n||!e.contains(n))return null;const r=document.createRange();r.selectNodeContents(e);r.setEnd(n,v);return r.toString().length};const visible=x=>Boolean(x&&x.getClientRects().length);return{host:{text:e.textContent,focus:document.activeElement.id,selection:[offset(sel.anchorNode,sel.anchorOffset),offset(sel.focusNode,sel.focusOffset)]},rootHidden:s.querySelector('.pd-root').hidden,title:s.querySelector('.pd-title').textContent,hint:visible(s.querySelector('.pd-hint'))?s.querySelector('.pd-hint').textContent:'',count:visible(s.querySelector('.pd-count'))?s.querySelector('.pd-count').textContent:'',paletteText:s.textContent,visibleText:[...s.querySelectorAll('*')].filter(x=>visible(x)&&!x.children.length).map(x=>x.textContent),actions:[...s.querySelectorAll('.pd-ask button')].filter(visible).map(x=>x.getAttribute('aria-label')),pending:window.held.length,messages:window.messages,usage:window.messages.filter(m=>m.type==='PROMPTS_RECORD_USAGE'),copies:window.copies,hostEnters:window.hostEnters}});
   const tree=await cdp.send('DOM.getDocument',{depth:-1,pierce:true});let shadow;const walk=n=>{if(n.attributes?.some((v,i,a)=>i%2===0&&v==='id'&&a[i+1]==='promptdeck-root'))shadow=n.shadowRoots?.[0];for(const c of [...n.children??[],...n.shadowRoots??[]])walk(c)};walk(tree.root);const ids=new Set();const collect=n=>{ids.add(n.backendNodeId);for(const c of n.children??[])collect(c)};if(shadow)collect(shadow);const ax=await cdp.send('Accessibility.getFullAXTree');const state={label,dom,ax:ax.nodes.filter(n=>!n.ignored&&ids.has(n.backendDOMNodeId)).map(n=>({role:n.role?.value,name:n.name?.value}))};group.states.push(state);await page.screenshot({path:new URL('./candidate-'+label+'.png',import.meta.url).pathname});await writeFile(output,JSON.stringify({...report,incomplete:true},null,2)+'\n');return state;
  }
  const privateSafe=s=>!s.dom.paletteText.includes(criteria.fixture.runtimeError)&&!s.dom.paletteText.includes(criteria.fixture.prefix.trim())&&!s.ax.some(n=>n.name?.includes(criteria.fixture.runtimeError)||n.name?.includes(criteria.fixture.prefix.trim()));
  const noAction=s=>!/enter\s+(insert|copy|choose)/i.test(s.dom.hint)&&s.dom.actions.length===0;
  const exactHost=(a,b)=>equal(a.dom.host,b.dom.host);
  const pause=()=>page.waitForTimeout(80);
  await page.evaluate(value=>window.type(value),initial);const waiting=await snap('initial-held');
  if(mode==='truthful-initial-wait-and-match'){
   await page.evaluate(()=>window.reply('matching'));await pause();const ready=await snap('matching-no-enter');
   group.checks={waitingTruth:/loading|waiting/i.test(waiting.dom.title)&&!/no matching/i.test(waiting.dom.title)&&waiting.dom.count===''&&noAction(waiting),exactHost:exactHost(waiting,ready)&&ready.dom.host.text===initial,readyResult:ready.dom.title===criteria.fixture.title&&ready.dom.count==='1/1'&&/enter insert/i.test(ready.dom.hint),zeroUsage:ready.dom.usage.length===0,privacy:[waiting,ready].every(privateSafe)};
  }else if(mode==='safe-error-same-command-enter-retry'){
   await page.evaluate(()=>window.reply('failure'));await pause();const failed=await snap('failed');await page.keyboard.press('Enter');await pause();const retry=await snap('retry-held');
   if(retry.dom.pending)await page.evaluate(()=>window.reply('matching'));await pause();const recovered=await snap('retry-recovered');
   group.laterEnterIssued=false;if(recovered.dom.host.text===initial&&recovered.dom.title===criteria.fixture.title){group.laterEnterIssued=true;await page.keyboard.press('Enter');await pause()}
   const done=await snap('later-ready-enter');
   group.checks={safeError:/could not|couldn.t|unable|unavailable|failed|error/i.test(failed.dom.title)&&/enter.*retry/i.test(failed.dom.hint)&&failed.dom.count===''&&noAction(failed),privacy:group.states.every(privateSafe),retryOnce:retry.dom.pending===1&&retry.dom.messages.filter(m=>m.type==='PROMPTS_LIST').length===2,retryPreserves:exactHost(waiting,failed)&&exactHost(waiting,retry)&&exactHost(waiting,recovered)&&recovered.dom.title===criteria.fixture.title&&recovered.dom.usage.length===0,readyPositive:group.laterEnterIssued&&done.dom.host.text===inserted&&done.dom.host.focus==='draft'&&equal(done.dom.host.selection,[inserted.length,inserted.length])&&done.dom.usage.length===1,hostEnterBlocked:done.dom.hostEnters===0};
  }else if(mode==='confirmed-empty-navigation'){
   await page.evaluate(()=>window.reply('empty'));await pause();const empty=await snap('empty');await page.keyboard.press('Enter');const afterEnter=await snap('empty-enter');await page.keyboard.press('Tab');const tab=await snap('empty-tab');await page.evaluate(value=>window.type(value),initial);await page.keyboard.press('Escape');const escaped=await snap('empty-escape');await page.keyboard.press('Enter');const positive=await snap('dismissed-host-enter');
   group.checks={confirmedEmpty:/no matching/i.test(empty.dom.title)&&!/loading|retry/i.test(empty.dom.title+' '+empty.dom.hint)&&noAction(empty),emptyEnterPreserves:exactHost(empty,afterEnter)&&afterEnter.dom.usage.length===0&&afterEnter.dom.hostEnters===0,tabNext:tab.dom.rootHidden&&tab.dom.host.focus==='next',escapePreserves:escaped.dom.rootHidden&&escaped.dom.host.text===initial,hostObserverPositive:positive.dom.hostEnters===1,privacy:group.states.every(privateSafe)};
  }else{
   await page.evaluate(()=>window.reply('matching'));await pause();const ready=await snap('ask-ready');await page.evaluate(()=>window.refresh());await page.waitForFunction(()=>window.held.length===1);const refreshing=await snap('refresh-held');await page.evaluate(()=>window.reply('failure'));await pause();const failed=await snap('refresh-failed');await page.keyboard.press('Enter');const ask=await snap('ask-after-failure');
   const insert=page.locator('#promptdeck-root').getByRole('button',{name:'Insert selected prompt',exact:true});group.insertClicked=false;if(ask.dom.actions.includes('Insert selected prompt')){group.insertClicked=true;await insert.click();await pause()}const done=await snap('ask-inserted');
   group.checks={knownMatchPreserved:[ready,refreshing,failed].every(s=>s.dom.title===criteria.fixture.title&&/enter choose/i.test(s.dom.hint))&&exactHost(ready,failed),askPreserved:ask.dom.actions.includes('Insert selected prompt')&&ask.dom.actions.includes('Copy selected prompt')&&exactHost(ready,ask)&&ask.dom.usage.length===0,insertPositive:group.insertClicked&&done.dom.host.text===inserted&&done.dom.host.focus==='draft'&&equal(done.dom.host.selection,[inserted.length,inserted.length])&&done.dom.usage.length===1,privacy:group.states.every(privateSafe)};
  }
  group.checks.zeroClipboard=group.states.every(s=>s.dom.copies===0);group.checks.noPageErrors=group.errors.length===0;group.passed=Object.values(group.checks).every(Boolean);await cdp.detach();await page.close();
 }
}catch(e){report.error=String(e.stack??e)}finally{await context?.close();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true});report.cleanup={contextClosed:true,serverClosed:true,profileRemoved:true};}
report.passed=report.results.filter(r=>r.passed).length;report.total=report.results.length;await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,total:report.total,error:report.error,checks:report.results.map(g=>({id:g.id,checks:g.checks})),cleanup:report.cleanup},null,2));
