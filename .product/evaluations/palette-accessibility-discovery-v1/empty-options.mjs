import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
const [distArg, revision, fixtureArg, output] = process.argv.slice(2);
const dist = resolve(distArg), fixtures = JSON.parse(await readFile(fixtureArg)).fixtures;
const directory = await mkdtemp(resolve(tmpdir(), 'pd-empty-options-'));
const server = createServer((_request,response) => { response.setHeader('Content-Type','text/html');response.end('<label>Host prompt<textarea aria-label="Host prompt"></textarea></label>'); });
await new Promise(done => server.listen(0,'127.0.0.1',done));
let context;
try {
  context = await chromium.launchPersistentContext(resolve(directory,'profile'),{headless:true,executablePath:chromium.executablePath(),permissions:[],args:[`--disable-extensions-except=${dist}`,`--load-extension=${dist}`]});
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const manager = await context.newPage();
  await manager.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await manager.getByLabel('Prompt title',{exact:true}).waitFor();
  const response = await manager.evaluate(prompts => chrome.runtime.sendMessage({type:'PROMPTS_REPLACE_ALL',prompts}),fixtures);
  if(!response.ok)throw Error(response.error);
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.locator('#promptdeck-root').waitFor({state:'attached'});
  await new Promise(done => setTimeout(done,150));
  await page.getByLabel('Host prompt',{exact:true}).focus();
  await page.keyboard.type(';;common');
  await page.locator('.pd-title').filter({hasText:'Common alpha note'}).waitFor();
  await page.keyboard.press('Control+ArrowDown');
  await page.locator('[role="listbox"]').waitFor({state:'visible'});
  const dom = await page.evaluate(() => {
    const shadow=document.querySelector('#promptdeck-root').shadowRoot;
    return {focus:document.activeElement.getAttribute('aria-label'),options:[...shadow.querySelectorAll('[role="option"]')].map(element=>{const box=element.getBoundingClientRect();return{id:element.id,hidden:element.hidden,computedDisplay:getComputedStyle(element).display,text:element.textContent,name:element.getAttribute('aria-label'),rect:{x:box.x,y:box.y,width:box.width,height:box.height}};})};
  });
  const cdp=await context.newCDPSession(page);
  const ax=await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  const report={evidenceType:'synthetic headless Chromium bounded third trial for empty option observation',revision,dist,dom,ax,exposedOptions:ax.nodes.filter(node=>!node.ignored&&node.role?.value==='option')};
  await writeFile(output,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(dom));
} finally {await context?.close();await new Promise(done=>server.close(done));await rm(directory,{recursive:true,force:true});}
