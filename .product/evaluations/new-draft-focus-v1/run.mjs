import { chromium } from 'playwright-core';
import { mkdtemp, mkdir, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [distArg, revision, output, imageArg] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST FULL_REVISION OUTPUT_JSON [IMAGE_DIR]');
const dist = resolve(distArg), here = dirname(fileURLToPath(import.meta.url));
const scenarios = JSON.parse(await readFile(resolve(here, 'scenarios.json')));
const profile = await mkdtemp(resolve(tmpdir(), 'pd-new-focus-v1-'));
const images = imageArg ? resolve(imageArg) : null;
if (images) await mkdir(images, { recursive: true });
const results = [], preflight = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pause = ms => new Promise(done => setTimeout(done, ms));
let context;
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage(); page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    const native = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.newFocusProbe = { native, mode: null, held: false, ready: false, release: null, reply: null, requests: [], writes: [], forwarded: 0, delivered: 0, suppressState: false };
    const addStorageListener = chrome.storage.onChanged.addListener.bind(chrome.storage.onChanged);
    chrome.storage.onChanged.addListener = listener => addStorageListener((...args) => { if (!window.newFocusProbe.suppressState) listener(...args); });
    chrome.runtime.sendMessage = (message, ...args) => {
      const p = window.newFocusProbe;
      p.requests.push(JSON.parse(JSON.stringify(message)));
      if (['PROMPTS_SAVE', 'PROMPTS_DELETE', 'PROMPTS_REPLACE_ALL', 'SETTINGS_SAVE'].includes(message.type)) p.writes.push(JSON.parse(JSON.stringify(message)));
      if (!p.mode || message.type !== 'PROMPTS_LIST') return native(message, ...args);
      const mode = p.mode; p.mode = null; p.held = true; p.ready = false;
      const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
      const hold = (reply, deliver) => { p.reply = JSON.parse(JSON.stringify(reply)); p.ready = true; p.release = () => { p.release = null; p.held = false; p.delivered++; deliver(reply); }; };
      if (callback) {
        if (mode === 'failure') { hold({ ok: false, error: 'Synthetic New list read failed' }, callback); return; }
        p.forwarded++;
        return native(message, reply => hold(reply, callback));
      }
      return new Promise((resolve, reject) => {
        if (mode === 'failure') { hold({ ok: false, error: 'Synthetic New list read failed' }, resolve); return; }
        p.forwarded++;
        native(message, ...args).then(reply => hold(reply, resolve), reject);
      });
    };
  });
  await page.goto(url);
  const title = () => page.getByLabel('Prompt title', { exact: true });
  const body = () => page.getByLabel('Prompt content', { exact: true });
  const search = () => page.getByLabel('Search prompts', { exact: true });
  const newButton = () => page.locator('button[aria-label="New prompt"]');
  const save = () => page.getByRole('button', { name: 'Save', exact: true });
  await title().waitFor();
  const send = async message => page.evaluate(async message => { const r = await window.newFocusProbe.native(message); if (!r.ok) throw Error(r.error); return r.data; }, message);
  const saved = () => send({ type: 'PROMPTS_LIST' });
  const seed = (await saved())[0];
  const fixture = (id, name, command) => ({ ...seed, id, title: name, command, aliases: [], tags: [], description: 'Synthetic focus fixture', variants: [], variables: {}, body: 'Saved exact body ' + id, defaultVersionId: 'v1', versions: [{ ...seed.versions[0], id: 'v1', promptId: id, content: 'Saved exact body ' + id, isDefault: true }] });
  const main = fixture('focus-main', 'Saved research', '/focus-main'), other = fixture('focus-other', 'Other research', '/focus-other');
  const settingsBefore = await send({ type: 'SETTINGS_GET' });
  const active = () => page.evaluate(() => { const e = document.activeElement; return { tag: e.tagName, label: e.getAttribute('aria-label'), text: e.tagName === 'BODY' ? '' : e.textContent.trim(), value: 'value' in e ? e.value : null, selection: 'selectionStart' in e ? [e.selectionStart, e.selectionEnd, e.selectionDirection] : null }; });
  const fields = async () => ({ title: await title().inputValue(), body: await body().inputValue(), command: await page.getByLabel('Command', { exact: true }).inputValue(), aliases: await page.getByLabel('Aliases', { exact: true }).inputValue(), note: await page.getByLabel('Changelog', { exact: true }).inputValue() });
  const probe = () => page.evaluate(() => { const p = window.newFocusProbe; return { held: p.held, ready: p.ready, reply: p.reply, requests: p.requests, writes: p.writes, forwarded: p.forwarded, delivered: p.delivered, focusEvents: p.focusEvents }; });
  const isStage = () => page.locator('[data-pd-editor-new]').count();
  const row = name => page.locator('.pd-sidebar-prompts button').filter({ hasText: name });
  async function chooseSaved(name) {
    await row(name).click();
    await page.waitForFunction(expected => document.querySelector('[aria-label="Prompt title"]').value === expected, name);
  }
  async function reset(width, empty = false) {
    await page.setViewportSize({ width, height: 900 });
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: empty ? [] : [main, other] });
    await page.reload();
    if (empty) await page.getByRole('heading', { name: 'Create your first prompt' }).waitFor();
    else { await title().waitFor(); await row(main.title).click(); await page.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]').value === 'Saved research'); }
    await page.evaluate(() => { const p = window.newFocusProbe; p.requests = []; p.writes = []; p.focusEvents = []; document.addEventListener('focusin', e => p.focusEvents.push({ label: e.target.getAttribute('aria-label'), tag: e.target.tagName, value: 'value' in e.target ? e.target.value : null })); });
  }
  async function arm(mode = 'hold') { await page.evaluate(mode => { window.newFocusProbe.mode = mode; }, mode); }
  async function ready() { await page.waitForFunction(() => window.newFocusProbe.ready); }
  async function release() { await page.evaluate(() => window.newFocusProbe.release()); await page.waitForFunction(() => !document.querySelector('button[aria-label="New prompt"]').disabled); await pause(150); }
  async function sidebarKeyboard() { await search().focus(); await page.keyboard.press('Tab'); const before = await active(); await page.keyboard.press('Enter'); return before; }
  async function stageReady() { await page.locator('[data-pd-editor-new]').waitFor(); await page.waitForFunction(() => !document.querySelector('button[aria-label="New prompt"]').disabled); }
  async function geometry() {
    return title().evaluate(e => { const b = e.getBoundingClientRect(), pane = e.closest('main').getBoundingClientRect(), hit = document.elementFromPoint(b.x+b.width/2,b.y+b.height/2); return { box: { x:b.x,y:b.y,width:b.width,height:b.height,right:b.right,bottom:b.bottom }, viewport:{width:innerWidth,height:innerHeight}, pane:{x:pane.x,y:pane.y,right:pane.right,bottom:pane.bottom}, fullVisible:b.width>0&&b.height>0&&b.x>=Math.max(0,pane.x)-0.5&&b.right<=Math.min(innerWidth,pane.right)+0.5&&b.y>=Math.max(0,pane.y)-0.5&&b.bottom<=Math.min(innerHeight,pane.bottom)+0.5, centerHit:hit===e, managerScroll:document.querySelector('.pd-manager').scrollTop, paneScroll:e.closest('main').scrollTop }; });
  }
  async function handoff(text = 'Research notes') {
    await stageReady();
    const before = await active(), placeholder = await title().inputValue(), box = await geometry();
    await page.keyboard.type(text);
    const after = await active(), draft = await fields();
    return { before, placeholder, geometry:box, after, draft, checks:{titleFocused:before.label==='Prompt title',placeholderSelected:before.selection?.[0]===0&&before.selection?.[1]===placeholder.length,immediateExactTitle:draft.title===text&&after.label==='Prompt title',titleVisible:box.fullVisible&&box.centerHit} };
  }
  await reset(1280);
  for (const callback of [false,true]) {
    await arm();
    await page.evaluate(callback => { window.preflightReply=null; if(callback) chrome.runtime.sendMessage({type:'PROMPTS_LIST'},r=>window.preflightReply=r); else chrome.runtime.sendMessage({type:'PROMPTS_LIST'}).then(r=>window.preflightReply=r); },callback);
    await ready(); const held=await probe(); await release(); await page.waitForFunction(()=>window.preflightReply!==null);
    preflight.push({callback,held,response:await page.evaluate(()=>window.preflightReply),after:await probe()});
  }
  for (const scenario of scenarios) {
    const observations=[];
    for (const width of scenario.widths) {
      const empty=scenario.id.startsWith('empty-'); await reset(width,empty); const beforeSaved=await saved();
      const observation={width,checks:{}};
      if (['keyboard-sidebar','pointer-sidebar','empty-central-keyboard','empty-central-pointer'].includes(scenario.id)) {
        if(scenario.id==='keyboard-sidebar') observation.activation=await sidebarKeyboard();
        if(scenario.id==='pointer-sidebar') await newButton().click();
        if(empty) { const central=page.locator('main').getByRole('button',{name:'New prompt',exact:true}); if(scenario.id.endsWith('keyboard')) { await central.focus();await page.keyboard.press('Enter'); } else await central.click(); }
        observation.handoff=await handoff(); Object.assign(observation.checks,observation.handoff.checks);
      } else if(scenario.id.startsWith('held-')) {
        await arm(); observation.activation=await sidebarKeyboard(); await ready(); observation.held=await probe();
        if(scenario.id==='held-search-input') { await search().fill('Later search');await search().evaluate(e=>e.setSelectionRange(2,8,'backward')); }
        if(scenario.id==='held-old-editor-input') { await title().fill('Later authored title');await body().fill('Later authored body');await page.getByLabel('Aliases',{exact:true}).fill('/later-alias');await page.getByLabel('Changelog',{exact:true}).fill('Later version note');await page.getByLabel('Changelog',{exact:true}).evaluate(e=>e.setSelectionRange(2,8,'backward')); }
        if(scenario.id==='held-other-prompt') await chooseSaved(other.title);
        observation.beforeRelease={active:await active(),fields:await fields(),search:await search().inputValue()};
        await release(); observation.afterRelease={active:await active(),fields:await fields(),search:await search().inputValue(),stage:await isStage()};
        if(scenario.id==='held-no-action') { observation.handoff=await handoff();Object.assign(observation.checks,observation.handoff.checks); }
        else {
          observation.checks.noStaleStage=observation.afterRelease.stage===0;
          observation.checks.exactContext=isDeepStrictEqual(observation.beforeRelease,{active:observation.afterRelease.active,fields:observation.afterRelease.fields,search:observation.afterRelease.search});
          await page.keyboard.type('X');observation.afterNextKey={active:await active(),fields:await fields(),search:await search().inputValue()};
          if(scenario.id==='held-search-input') observation.checks.nextKeySameTarget=observation.afterNextKey.active.label==='Search prompts'&&observation.afterNextKey.search==='LaXarch';
          if(scenario.id==='held-old-editor-input') observation.checks.nextKeySameTarget=observation.afterNextKey.active.label==='Changelog'&&observation.afterNextKey.fields.note==='LaXrsion note';
          if(scenario.id==='held-other-prompt') observation.checks.nextKeySameTarget=observation.afterNextKey.fields.title===other.title;
          observation.afterSupersession=await probe();
          if(await isStage()) {
            await search().fill('');
            const acceptDiscard = dialog => dialog.accept(); page.on('dialog',acceptDiscard);
            try { await chooseSaved(other.title); } finally { page.off('dialog',acceptDiscard); }
          }
          observation.freshActivation=await sidebarKeyboard();observation.freshHandoff=await handoff('Fresh title');
          observation.checks.explicitFreshWorks=Object.values(observation.freshHandoff.checks).every(Boolean);
        }
        observation.checks.oneDelivery=observation.held.forwarded===1&&(await probe()).delivered===1;
      } else if(scenario.id==='cancel-dirty-stage') {
        await newButton().click();await stageReady();await title().fill('Dirty stage');await body().fill('Dirty stage body');const before=await fields();
        await page.evaluate(()=>{window.newFocusProbe.requests=[];});
        let confirmation;page.once('dialog',async d=>{confirmation=d.message();await d.dismiss();});await newButton().click();
        observation.confirmation=confirmation;observation.afterFields=await fields();
        observation.checks.exactDirtyDraft=isDeepStrictEqual(before,observation.afterFields);
        observation.checks.noRead=(await probe()).requests.filter(r=>r.type==='PROMPTS_LIST').length===0;
      } else if(scenario.id==='failed-new-read') {
        await body().fill('Keep body on failed New');await body().evaluate(e=>e.setSelectionRange(2,8,'backward'));observation.beforeFields=await fields();
        await arm('failure');await sidebarKeyboard();await ready();observation.beforeFailure=await active();await release();
        observation.afterFields=await fields();observation.afterFailure=await active();observation.text=await page.locator('main').innerText();
        observation.checks.exactFields=isDeepStrictEqual(observation.beforeFields,observation.afterFields);
        observation.checks.noStage=await isStage()===0;observation.checks.noHandoff=observation.afterFailure.label!=='Prompt title';observation.checks.failureVisible=observation.text.includes('Synthetic New list read failed');
      } else if(scenario.id==='latest-runtime-command') {
        await page.evaluate(()=>window.newFocusProbe.suppressState=true);
        const owned=fixture('runtime-owned','Newly saved owner','/new-prompt');await send({type:'PROMPTS_REPLACE_ALL',prompts:[main,other,owned]});await pause(150);
        observation.beforeDisplayed=await page.locator('.pd-sidebar-prompts').innerText();observation.currentSaved=await saved();await sidebarKeyboard();observation.handoff=await handoff();
        Object.assign(observation.checks,observation.handoff.checks);observation.checks.freshSuggestedCommand=observation.handoff.draft.command==='new-prompt-2';
        observation.expectedSaved=observation.currentSaved;
        await page.evaluate(()=>window.newFocusProbe.suppressState=false);await send({type:'SETTINGS_SAVE',settings:settingsBefore});await pause(250);observation.restoredDisplay=await page.locator('.pd-sidebar-prompts').innerText();
        observation.checks.restoredNotification=observation.restoredDisplay.includes('Newly saved owner');
      } else if(scenario.id==='save-refresh-selection-no-repeat') {
        await sidebarKeyboard();observation.handoff=await handoff();await body().fill('First real body');await save().click();await page.waitForFunction(()=>!document.querySelector('[data-pd-editor-new]'));
        await page.waitForFunction(()=>[...document.querySelectorAll('main header span')].some(e=>e.textContent==='Saved locally'));
        observation.afterFirstSave={active:await active(),fields:await fields(),saved:await saved()};
        const created=observation.afterFirstSave.saved.find(p=>!beforeSaved.some(old=>old.id===p.id));observation.createdId=created?.id;
        observation.checks.firstSaveOneVersion=created?.versions.length===1&&created.versions[0].content==='First real body';
        observation.checks.noSaveHandoff=observation.afterFirstSave.active.label!=='Prompt title';
        await body().focus();await body().evaluate(e=>e.setSelectionRange(2,8,'backward'));observation.beforeRefresh=await active();
        await send({type:'SETTINGS_SAVE',settings:settingsBefore});await pause(250);observation.afterRefresh=await active();
        observation.checks.noRefreshHandoff=isDeepStrictEqual(observation.beforeRefresh,observation.afterRefresh);
        await title().fill('Research notes revised');await body().fill('Second real body');await save().click();await pause(200);observation.afterSecondSave={active:await active(),saved:await saved()};
        observation.checks.noSecondHandoff=observation.afterSecondSave.active.label!=='Prompt title';observation.checks.secondVersion=observation.afterSecondSave.saved.find(p=>p.id===observation.createdId)?.versions.length===2;
        await chooseSaved(other.title);observation.afterSelection={active:await active(),fields:await fields()};observation.checks.noSelectionHandoff=observation.afterSelection.active.label!=='Prompt title'&&observation.afterSelection.fields.title===other.title;
      }
      observation.savedAfter=await saved();observation.probe=await probe();
      if(scenario.id!=='save-refresh-selection-no-repeat') { observation.checks.savedExact=isDeepStrictEqual(observation.expectedSaved??beforeSaved,observation.savedAfter);observation.checks.noWrites=observation.probe.writes.length===0; }
      if(images) {observation.screenshot=resolve(images,scenario.id+'-'+width+'.png');await page.screenshot({path:observation.screenshot});}
      observation.pass=Object.values(observation.checks).every(Boolean);observations.push(observation);
    }
    results.push({id:scenario.id,observations,pass:observations.every(o=>o.pass)});
    await writeFile(output,JSON.stringify({revision,incomplete:true,preflight,results},null,2)+'\n');
  }
  const paths=['manifest.json','background/index.js',...(await readdir(resolve(dist,'assets'))).filter(f=>f.startsWith('options-')&&f.endsWith('.js')).map(f=>'assets/'+f)];
  const artifacts=await Promise.all(paths.map(async path=>({path,sha256:hash(await readFile(resolve(dist,path)))})));
  const report={revision,dist,evidenceType:'synthetic actual Chromium New scope and focus',browser:context.browser()?.version(),runnerSha256:hash(await readFile(fileURLToPath(import.meta.url))),scenarioSha256:hash(await readFile(resolve(here,'scenarios.json'))),artifacts,preflight,passed:results.filter(r=>r.pass).length,total:results.length,results};
  await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,total:report.total,results:results.map(r=>({id:r.id,pass:r.pass,observations:r.observations.map(o=>({width:o.width,checks:o.checks}))}))}));
} finally {await context?.close();await rm(profile,{recursive:true,force:true});}
