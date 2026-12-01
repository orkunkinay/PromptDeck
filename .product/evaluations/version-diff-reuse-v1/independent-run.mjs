import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const { chromium } = await import(pathToFileURL(path.resolve('node_modules/playwright-core/index.mjs')));
const [extension, output, revision] = process.argv.slice(2);
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-independent-diff032-'));
const results = [];
let context;
const same = (text) => ({ type: 'same', text });
const replacement = (left, right) => [same('repeat'), {type:'remove',text:left}, {type:'add',text:right}, same('repeat'), same('tail')];
const tieRows = [same('repeat'), {type:'remove',text:'A'}, same('repeat'), {type:'add',text:'A'}, same('tail')];
try {
  context = await chromium.launchPersistentContext(profile, { headless:true, executablePath:chromium.executablePath(), viewport:{width:1440,height:1000}, args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage(); page.setDefaultTimeout(6000); await page.goto(url);
  await page.getByLabel('Prompt title',{exact:true}).waitFor();
  const send = async (message) => { const reply = await page.evaluate((m)=>chrome.runtime.sendMessage(m),message); if(!reply.ok)throw Error(JSON.stringify(reply));return reply.data; };
  const seed = (await send({type:'PROMPTS_LIST'}))[0], stamp='2026-01-01T00:00:00.000Z';
  const fixture = {...seed,id:'diff032-independent',title:'Repeated comparison',command:'/diff032-independent',aliases:[],tags:[],description:'',variables:{},variants:[],body:'repeat\nB\nrepeat\ntail',defaultVersionId:'v2',usageCount:0,useCount:0,hostUseStats:{},lastUsedAt:undefined,
    versions:['repeat\nA\nrepeat\ntail','repeat\nB\nrepeat\ntail','repeat\nA\nrepeat\ntail','repeat\nrepeat\nA\ntail'].map((content,i)=>({id:`v${i+1}`,promptId:'diff032-independent',content,label:`Version ${i+1}`,changelog:'Synthetic fixed fixture',createdAt:stamp,createdBy:'local user',isDefault:i===1}))};
  const other={...fixture,id:'diff032-other',title:'Other comparison',command:'/diff032-other',body:'other\nother',defaultVersionId:'v1',versions:[{...fixture.versions[0],promptId:'diff032-other',content:'other\nother'}]};
  const title=()=>page.getByLabel('Prompt title',{exact:true}), body=()=>page.getByLabel('Prompt content',{exact:true});
  const left=()=>page.getByLabel('Left version',{exact:true}),right=()=>page.getByLabel('Right version',{exact:true});
  const current=async()=> (await send({type:'PROMPTS_LIST'})).find(p=>p.id===fixture.id);
  async function select(item){await page.getByRole('button',{name:`${item.title} ${item.command}`,exact:true}).click();await page.waitForFunction(t=>document.querySelector('[aria-label="Prompt title"]')?.value===t,item.title);}
  async function prepare(){await send({type:'PROMPTS_REPLACE_ALL',prompts:[fixture,other]});await page.reload();await select(fixture);await page.waitForTimeout(100);}
  const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  async function snapshot(){const rows=await page.getByRole('region',{name:'Version diff',exact:true}).locator(':scope > div').evaluateAll(elements=>elements.map(el=>({type:el.className.includes('text-emerald-300')?'add':el.className.includes('text-red-300')?'remove':'same',rendered:el.textContent})));return {left:await left().inputValue(),right:await right().inputValue(),rows,hash:createHash('sha256').update(JSON.stringify(rows)).digest('hex')};}
  async function check(name,expected,leftId,rightId,extra={}){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const observed=await snapshot(),rendered=expected.map(row=>({type:row.type,rendered:(row.type==='add'?'+ ':row.type==='remove'?'- ':'  ')+row.text}));results.push({name,passed:JSON.stringify(observed.rows)===JSON.stringify(rendered)&&observed.left===leftId&&observed.right===rightId&&extra.passed!==false,expected:{left:leftId,right:rightId,rows:rendered},observed,details:extra});}
  await prepare();await check('initial repeated-line exact rows',replacement('A','B'),'v1','v2');
  await left().selectOption('v2');await right().selectOption('v1');await check('both selector directions',replacement('B','A'),'v2','v1');
  await left().selectOption('v1');await right().selectOption('v4');await check('repeated-line tie exact row order',tieRows,'v1','v4');
  await select(other);await check('switch to distinct prompt',[same('other'),same('other')],'v1','v1');
  await select(fixture);await check('switch back resets intended pair',replacement('A','B'),'v1','v2');
  let saved=await current();const ids=saved.versions.map(v=>v.id);
  await send({type:'PROMPTS_SAVE',prompt:{...saved,versions:saved.versions.map(v=>v.id==='v1'?{...v,content:'repeat\nA-left\nrepeat\ntail'}:v)},minorEdit:true});await page.waitForTimeout(400);
  saved=await current();await check('same-ID left content edit invalidates',replacement('A-left','B'),'v1','v2',{versionIdsUnchanged:JSON.stringify(ids)===JSON.stringify(saved.versions.map(v=>v.id)),passed:JSON.stringify(ids)===JSON.stringify(saved.versions.map(v=>v.id))});
  const peer=await context.newPage();await peer.goto(url);await peer.getByRole('button',{name:`${fixture.title} ${fixture.command}`,exact:true}).click();await peer.getByLabel('Prompt content',{exact:true}).fill('repeat\nB-right\nrepeat\ntail');await peer.getByLabel('Minor edit without version',{exact:true}).check();await peer.getByRole('button',{name:'Save',exact:true}).click();await peer.getByText('Saved locally',{exact:true}).first().waitFor();await peer.close();await page.waitForTimeout(400);
  saved=await current();await check('actual other-tab same-ID right minor edit invalidates',replacement('A-left','B-right'),'v1','v2',{versionIdsUnchanged:JSON.stringify(ids)===JSON.stringify(saved.versions.map(v=>v.id)),passed:JSON.stringify(ids)===JSON.stringify(saved.versions.map(v=>v.id))});
  await prepare();await title().fill('Unsaved independent title');await body().fill('Unsaved independent body');await page.getByLabel('Changelog',{exact:true}).fill('Unsaved independent note');
  const draft=async()=>({title:await title().inputValue(),body:await body().inputValue(),note:await page.getByLabel('Changelog',{exact:true}).inputValue()});
  const before=await draft();await page.getByLabel('v1 label',{exact:true}).fill('Local rail label');await send({type:'PROMPTS_RECORD_USAGE',id:fixture.id,host:'synthetic.invalid'});await page.waitForTimeout(400);
  await check('usage and label preserve pair and full draft',replacement('A','B'),'v1','v2',{draft:await draft(),passed:JSON.stringify(before)===JSON.stringify(await draft())&&await page.getByLabel('v1 label',{exact:true}).inputValue()==='Local rail label'});
  await page.getByLabel('Set v1 as default version',{exact:true}).click();await paint();await check('default changes pair and intended body',[same('repeat'),same('A'),same('repeat'),same('tail')],'v1','v1',{draft:await draft(),passed:await body().inputValue()===fixture.versions[0].content&&await title().inputValue()===before.title});
  await page.getByLabel('Restore v2 as latest version',{exact:true}).click();await paint();await check('restore extends local history and comparison',replacement('A','B'),'v1','v5',{draft:await draft(),passed:await body().inputValue()===fixture.versions[1].content&&await page.getByLabel('v5 label',{exact:true}).count()===1&&await title().inputValue()===before.title});
  page.on('dialog',dialog=>dialog.accept());await page.getByLabel('Delete v3',{exact:true}).click();await paint();await check('delete nondefault preserves comparison and draft',replacement('A','B'),'v1','v5',{draft:await draft(),passed:await page.getByLabel('v3 label',{exact:true}).count()===0&&await body().inputValue()===fixture.versions[1].content&&await title().inputValue()===before.title});
  await page.getByLabel('Delete v5',{exact:true}).click();await paint();await check('delete current default adopts remaining content',tieRows,'v1','v4',{draft:await draft(),passed:await page.getByLabel('v5 label',{exact:true}).count()===0&&await body().inputValue()===fixture.versions[3].content&&await title().inputValue()===before.title&&await page.getByLabel('Changelog',{exact:true}).inputValue()===before.note});
  await fs.writeFile(output,JSON.stringify({kind:'synthetic independent native extension correctness; no timings',revision,extension,passed:results.filter(r=>r.passed).length,total:results.length,results},null,2)+'\n');
}finally{await context?.close();await fs.rm(profile,{recursive:true,force:true});}
