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
  const observed=async()=>({editorPresent:await title(p).count(),title:await title(p).count()?await title(p).inputValue():null,body:await body(p).count()?await body(p).inputValue():null,command:await p.getByLabel('Command',{exact:true}).count()?await p.getByLabel('Command',{exact:true}).inputValue():null,subjectDefault:await p.getByLabel('Default value for subject',{exact:true}).count()?await p.getByLabel('Default value for subject',{exact:true}).inputValue():null,variant:await p.getByLabel('Variant name',{exact:true}).count()?await p.getByLabel('Variant name',{exact:true}).inputValue():null,note:await p.getByLabel('Changelog',{exact:true}).count()?await p.getByLabel('Changelog',{exact:true}).inputValue():null,minor:await p.getByLabel('Minor edit without version',{exact:true}).count()?await p.getByLabel('Minor edit without version',{exact:true}).isChecked():null,alerts:await p.getByRole('alert').allTextContents(),visibleText:await p.locator('body').innerText()});
  async function removeFromOther(target){const peer=await ctx.newPage();peer.setDefaultTimeout(5000);await peer.goto(url);await select(peer,target);peer.on('dialog',dialog=>dialog.accept());await peer.getByRole('button',{name:'Delete',exact:true}).click();await peer.waitForTimeout(250);await peer.close();await p.waitForTimeout(500);}
  await prepare();await dirty();let before=await observed();await removeFromOther(fixture);let after=await observed();
  results.push({name:'dirty selected saved record deleted in second tab',before,after,records:await runtime({type:'PROMPTS_LIST'})});
  await p.screenshot({path:(output||'/tmp/pd-delete-discovery')+'-dirty-fallback.png'});
  await select(p,seed);
  await title(p).fill('New fallback draft');await body(p).fill('New fallback unsaved body');
  const fallbackDirty=await observed();await runtime({type:'PROMPTS_RECORD_USAGE',id:seed.id,host:'synthetic.invalid'});await p.waitForTimeout(500);
  results.push({name:'new draft on fallback survives passive usage',before:fallbackDirty,after:await observed()});
  await prepare();before=await observed();await removeFromOther(fixture);after=await observed();
  results.push({name:'clean selected record remote deletion control',before,after,records:await runtime({type:'PROMPTS_LIST'})});
  await prepare();const ids=new Set((await runtime({type:'PROMPTS_LIST'})).map(x=>x.id));await p.getByRole('button',{name:'New prompt',exact:true}).click();await p.waitForTimeout(500);const created=(await runtime({type:'PROMPTS_LIST'})).find(x=>!ids.has(x.id));
  await body(p).fill('New draft {{subject}}');await p.getByRole('button',{name:'Add variant',exact:true}).click();await dirty();before=await observed();await removeFromOther(created);after=await observed();
  results.push({name:'dirty newly created prompt deleted in second tab',created,before,after,records:await runtime({type:'PROMPTS_LIST'})});
  await runtime({type:'PROMPTS_REPLACE_ALL',prompts:[fixture]});await p.reload();await select(p);await dirty();before=await observed();await removeFromOther(fixture);after=await observed();
  results.push({name:'dirty sole record deleted in second tab',before,after,records:await runtime({type:'PROMPTS_LIST'})});
  await p.screenshot({path:(output||'/tmp/pd-delete-discovery')+'-dirty-empty.png'});
  await runtime({type:'PROMPTS_REPLACE_ALL',prompts:[fixture]});await p.reload();await select(p);before=await observed();await removeFromOther(fixture);after=await observed();
  results.push({name:'clean sole record deleted in second tab control',before,after,records:await runtime({type:'PROMPTS_LIST'})});
  console.log(JSON.stringify({evidenceType:'synthetic-actual-browser',revision,extension,results},null,2));
} finally { await ctx?.close(); await rm(profile, { recursive: true, force: true }); }
