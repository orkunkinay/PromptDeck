import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [distArg, revision, output, imageArg] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST REVISION OUTPUT_JSON [IMAGE_DIR]');
const dist = resolve(distArg), profile = await mkdtemp(resolve(tmpdir(), 'pd-popup-trigger-'));
const images = imageArg ? resolve(imageArg) : null;
if (images) await mkdir(images, { recursive: true });
const manifestBytes = await readFile(resolve(dist, 'manifest.json'));
const manifest = JSON.parse(manifestBytes);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pause = ms => new Promise(done => setTimeout(done, ms));
const results = [];
const server = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end('<!doctype html><title>Synthetic trigger host</title><label>Host draft<textarea aria-label="Host draft"></textarea></label>');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const extensionRoot = `chrome-extension://${new URL(worker.url()).host}/`;
  const manager = await context.newPage(); manager.setDefaultTimeout(5000);
  await manager.goto(extensionRoot + manifest.options_page);
  await manager.getByLabel('Prompt title', { exact: true }).waitFor();
  const send = message => manager.evaluate(async message => {
    const response = await chrome.runtime.sendMessage(message);
    if (!response.ok) throw Error(response.error);
    return response.data;
  }, message);
  const before = await send({ type: 'PROMPTS_LIST' });
  const known = before[0];
  const initialSettings = await send({ type: 'SETTINGS_GET' });
  if (initialSettings.trigger !== ';;') throw Error('Default-control fixture did not start with expected trigger');
  for (const trigger of [';;', '@@']) {
    if (trigger !== ';;') {
      await manager.getByLabel('PromptDeck trigger', { exact: true }).fill(trigger);
      await manager.waitForFunction(async expected => {
        const response = await chrome.runtime.sendMessage({ type: 'SETTINGS_GET' });
        return response.ok && response.data.trigger === expected;
      }, trigger);
    }
    const settings = await send({ type: 'SETTINGS_GET' });
    const popup = await context.newPage(); await popup.setViewportSize({ width: 320, height: 600 });
    await popup.goto(extensionRoot + manifest.action.default_popup);
    await popup.getByRole('heading', { name: 'PromptDeck', exact: true }).waitFor();
    await popup.getByText(known.title, { exact: true }).waitFor();
    const guidance = await popup.locator('h1 + p').innerText();
    const popupRecord = { manifestEntry: manifest.action.default_popup, freshNavigation: true, guidance, text: await popup.locator('body').innerText() };
    if (images) { popupRecord.screenshot = resolve(images, trigger === ';;' ? 'default-popup.png' : 'custom-popup.png'); await popup.screenshot({ path: popupRecord.screenshot }); }
    await popup.close();
    const hosts = [];
    for (const typedTrigger of [';;', '@@']) {
      const host = await context.newPage(); host.setDefaultTimeout(5000);
      await host.goto(`http://127.0.0.1:${server.address().port}/`);
      await host.locator('#promptdeck-root').waitFor({ state: 'attached' });
      await pause(150);
      const field = host.getByLabel('Host draft', { exact: true });
      await field.fill('BEFORE\n');
      await host.keyboard.type(typedTrigger + known.command.replace(/^\//, ''));
      if (typedTrigger === trigger) await host.locator('.pd-title').filter({ hasText: known.title }).waitFor();
      await pause(150);
      const visible = await host.locator('.pd-root').isVisible();
      const record = { typedTrigger, input: await field.inputValue(), expectedInput: 'BEFORE\n' + typedTrigger + known.command.replace(/^\//, ''), paletteVisible: visible, palette: visible ? await host.locator('.pd-root').innerText() : null, selection: await field.evaluate(e => [e.selectionStart, e.selectionEnd, e.selectionDirection]) };
      if (images && typedTrigger === trigger) { record.screenshot = resolve(images, trigger === ';;' ? 'default-host.png' : 'custom-host.png'); await host.screenshot({ path: record.screenshot }); }
      hosts.push(record);
      await host.close();
    }
    const after = await send({ type: 'PROMPTS_LIST' });
    results.push({ configuredTrigger: trigger, settings, popup: popupRecord, hosts,
      observations: { guidanceMatchesConfiguration: guidance === `Type ${trigger} in any textbox.`, configuredTriggerOpens: hosts.find(h => h.typedTrigger === trigger).paletteVisible, otherTriggerInactive: !hosts.find(h => h.typedTrigger !== trigger).paletteVisible, noHostInsertion: hosts.every(h => h.input === h.expectedInput), savedRecordsExact: isDeepStrictEqual(before, after) } });
  }
  const paths = ['manifest.json', 'background/index.js', 'content/index.js', ... (await readdir(resolve(dist, 'assets'))).filter(f => /^popup-.*\.js$/.test(f)).map(f => 'assets/' + f)];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const report = { evidenceType: 'synthetic actual Chromium popup and host discovery', revision, dist, browser: context.browser()?.version(), popupSurface: 'actual manifest default_popup page rendered in an isolated extension tab at320px; toolbar opening itself unmeasured', knownPrompt: known, initialSettings, runnerSha256: hash(await readFile(new URL(import.meta.url))), artifacts, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(results.map(r => ({ trigger: r.configuredTrigger, guidance: r.popup.guidance, observations: r.observations }))));
} finally {
  await context?.close();
  await new Promise(done => server.close(done));
  await rm(profile, { recursive: true, force: true });
}
