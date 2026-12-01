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
  await prepare(); await dirty(); await remoteSave();
  const remoteBefore=await saved();
  const disabled=await p.getByRole('button',{name:'Save',exact:true}).isDisabled();
  const peer=await ctx.newPage(); await peer.goto(url); await select(peer,remoteBefore);
  await title(peer).fill('Newest remote title'); await body(peer).fill('Newest remote {{subject}}');
  await peer.getByLabel('Default value for subject',{exact:true}).fill('Newest default');
  await peer.getByLabel('Variant name',{exact:true}).fill('Newest variant');
  await peer.getByRole('button',{name:'Save',exact:true}).click(); await peer.getByText('Saved locally',{exact:true}).first().waitFor();
  await peer.close(); await p.waitForTimeout(500);
  const newest=await saved();
  const discard=p.getByRole('button',{name:'Discard draft and load saved',exact:true});
  await discard.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const adopted=await capture(), afterDiscard=await saved();
  results.push({name:'keyboard discard reads latest without write',passed:disabled&&adopted.title==='Newest remote title'&&adopted.body==='Newest remote {{subject}}'&&adopted.defaultValue==='Newest default'&&adopted.variant==='Newest variant'&&JSON.stringify(newest)===JSON.stringify(afterDiscard)&&await discard.count()===0,disabled,newest,afterDiscard,adopted});
  await prepare(); await dirty(); await p.getByLabel('Minor edit without version',{exact:true}).uncheck();
  await p.evaluate(()=>{const original=chrome.runtime.sendMessage.bind(chrome.runtime);window.restoreSaveSend=()=>chrome.runtime.sendMessage=original;chrome.runtime.sendMessage=(message,...rest)=>{if(message.type==='PROMPTS_SAVE'){window.releaseSave=()=>original(message,...rest);return;}return original(message,...rest);};});
  await p.getByRole('button',{name:'Save',exact:true}).click(); await p.waitForFunction(()=>typeof window.releaseSave==='function');
  await title(p).fill('Later local title'); await body(p).fill('Later local {{subject}}');
  const railDisabled=await p.getByLabel('v1 label',{exact:true}).isDisabled();
  await p.evaluate(()=>{window.releaseSave();window.restoreSaveSend();}); await p.waitForTimeout(600);
  const first=await saved(), retained=await capture();
  await p.getByRole('button',{name:'Save',exact:true}).click(); await p.waitForTimeout(600);
  const second=await saved();
  results.push({name:'post-submit edits extend acknowledged history on explicit next save',passed:railDisabled&&retained.title==='Later local title'&&retained.body==='Later local {{subject}}'&&first.versions.length===2&&second.versions.length===3&&second.versions.find(v=>v.id==='v2').content==='Local draft {{subject}}'&&second.versions.find(v=>v.id==='v3').content==='Later local {{subject}}',railDisabled,first,retained,second});
  console.log(JSON.stringify({revision,extension,results},null,2));
} finally { await ctx?.close(); await rm(profile, { recursive: true, force: true }); }
