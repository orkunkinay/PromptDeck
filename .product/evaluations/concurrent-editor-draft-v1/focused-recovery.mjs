import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
const [extensionArg, revision, output] = process.argv.slice(2);
const extension = resolve(extensionArg);
const profile = await mkdtemp(resolve(tmpdir(), 'pd-concurrent-draft-'));
let ctx;
try {
  ctx = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  await p.goto(url);
  await p.getByLabel('Prompt title', { exact: true }).waitFor();
  const runtime = async message => {
    const response = await p.evaluate(message => chrome.runtime.sendMessage(message), message);
    if (!response.ok) throw new Error(JSON.stringify(response));
    return response.data;
  };
  const seed = (await runtime({ type: "PROMPTS_LIST" }))[0];
  const fixture = {
    ...seed,
    id: "independent-refresh",
    command: "/independent-refresh",
    title: "Independent baseline",
    aliases: [],
    tags: [],
    description: "Evaluation fixture",
    body: "Saved {{subject}}",
    variables: {
      subject: { name: "subject", required: true, inputKind: "text" },
    },
    versions: [
      {
        id: "v1",
        promptId: "independent-refresh",
        label: "Original",
        content: "Saved {{subject}}",
        changelog: "Fixture baseline",
        createdBy: "local user",
        createdAt: "2026-01-01T00:00:00Z",
        isDefault: true,
      },
    ],
    defaultVersionId: "v1",
    variants: [
      {
        id: "holdout-variant",
        promptId: "independent-refresh",
        name: "Brief",
        suffix: "brief",
        description: "Fixture variant",
        content: "Saved variant",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ],
    usageCount: 0,
    useCount: 0,
    hostUseStats: {},
    lastUsedAt: undefined,
  };
  const title = page => page.getByLabel('Prompt title', { exact: true });
  const body = page => page.getByLabel('Prompt content', { exact: true });
  async function waitValue(locator, expected) {
    await locator.waitFor();
    await locator.evaluate((element, expected) => new Promise((resolve, reject) => {
      const start = performance.now();
      function check() {
        if (element.value === expected) return resolve();
        if (performance.now() - start > 4500) return reject(new Error('Unexpected selected value: ' + element.value));
        setTimeout(check, 20);
      }
      check();
    }), expected);
  }
  async function select(page, prompt = fixture) {
    await page.getByRole('button', { name: `${prompt.title} ${prompt.command}`, exact: true }).click();
    await waitValue(title(page), prompt.title);
    await waitValue(body(page), prompt.body);
  }
  async function prepare() {
    await runtime({ type: 'PROMPTS_REPLACE_ALL', prompts: [fixture, seed] });
    await p.reload(); await select(p);
  }
  const saved = async () => (await runtime({ type: 'PROMPTS_LIST' })).find(x => x.id === fixture.id);
  async function capture() {
    return {
      title: await title(p).inputValue(), body: await body(p).inputValue(),
      defaultValue: await p.getByLabel('Default value for subject', { exact: true }).inputValue(),
      variant: await p.getByLabel('Variant name', { exact: true }).inputValue(),
      note: await p.getByLabel('Changelog', { exact: true }).inputValue(),
      minor: await p.getByLabel('Minor edit without version', { exact: true }).isChecked()
    };
  }
  async function dirty() {
    await title(p).fill('Local draft title'); await body(p).fill('Local draft {{subject}}');
    await p.getByLabel('Default value for subject', { exact: true }).fill('Local default');
    await p.getByLabel('Variant name', { exact: true }).fill('Local variant');
    await p.getByLabel('Changelog', { exact: true }).fill('Local note');
    await p.getByLabel('Minor edit without version', { exact: true }).check();
  }
  async function remoteSave(target = fixture) {
    const other = await ctx.newPage();
    other.setDefaultTimeout(5000);
    await other.goto(url); await select(other, target);
    await title(other).fill('Remote title'); await body(other).fill('Remote body {{subject}}');
    await other.getByRole('button', { name: 'Save', exact: true }).click();
    await other.getByText('Saved locally', { exact: true }).first().waitFor();
    await other.close();
    // Fixed observation window also captures a destructive refresh without waiting for its expected values.
    await p.waitForTimeout(500);
  }
  const results=[];
  for(const width of [1280,640,375]) {
    await p.setViewportSize({width,height:720}); await prepare(); await dirty();
    const lower=p.getByLabel('Changelog',{exact:true}); await lower.focus();
    const selectionBefore=await lower.evaluate(el=>[el.selectionStart,el.selectionEnd,el.selectionDirection]);
    await remoteSave();
    const alert=p.getByRole('alert'), recovery=p.getByRole('button',{name:'Discard draft and load saved',exact:true});
    const bounds=await recovery.boundingBox(),alertBounds=await alert.boundingBox();
    const focused=await lower.evaluate(el=>document.activeElement===el);
    const lowerBounds=await lower.boundingBox();
    const selectionAfter=await lower.evaluate(el=>[el.selectionStart,el.selectionEnd,el.selectionDirection]);
    const snapshot=await capture();
    const scrollBefore=await p.evaluate(()=>{const main=document.querySelector('.pd-main-pane'),manager=document.querySelector('.pd-manager');return {mainOverflow:getComputedStyle(main).overflow,mainClient:main.clientWidth,mainScroll:main.scrollWidth,mainTop:main.scrollTop,managerClient:manager.clientWidth,managerScroll:manager.scrollWidth,managerTop:manager.scrollTop};});
    const remote=await saved();
    const beforeScreenshot=output?output.replace('.png','-'+width+'.png'):null;
    if(beforeScreenshot)await p.screenshot({path:beforeScreenshot});
    await recovery.focus();await p.keyboard.press('Enter');await p.waitForTimeout(450);
    results.push({name:'visible recovery from lower focused field '+width,passed:bounds&&bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width&&bounds.y+bounds.height<=720&&focused&&JSON.stringify(selectionBefore)===JSON.stringify(selectionAfter)&&lowerBounds.y>=alertBounds.y+alertBounds.height&&lowerBounds.y>=0&&lowerBounds.y+lowerBounds.height<=720&&snapshot.title==='Local draft title'&&await title(p).inputValue()==='Remote title'&&JSON.stringify(remote)===JSON.stringify(await saved()),width,bounds,alertBounds,focused,lowerBounds,selectionBefore,selectionAfter,snapshot,scrollBefore,scrollAfter:await p.evaluate(()=>{const main=document.querySelector(".pd-main-pane"),manager=document.querySelector(".pd-manager");return {mainOverflow:getComputedStyle(main).overflow,mainClient:main.clientWidth,mainScroll:main.scrollWidth,managerClient:manager.clientWidth,managerScroll:manager.scrollWidth};}),remoteUnchanged:JSON.stringify(remote)===JSON.stringify(await saved())});
  }
  console.log(JSON.stringify({revision,extension,results},null,2));
} finally { await ctx?.close(); await rm(profile, { recursive: true, force: true }); }
