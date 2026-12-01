import { createServer } from "node:http";
import { mkdtemp, rm, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
const [
  extensionArgument,
  revision,
  outputPrefix = "/tmp/pd-027-protected-native",
] = process.argv.slice(2);
const extension = resolve(extensionArgument);
const source = resolve(extension, "..");
const title = "PD-027-NATIVE-PROTECTED-EXCLUSIVE";
const server = createServer((req, res) =>
  res.end(
    `<title>${title}</title><h1>${title}</h1><button autofocus id="target">Shortcut test target</button><input aria-label="Host search"><input aria-label="Synthetic password" type="password" autocomplete="current-password" value="FAKE-PASSWORD-027"><input aria-label="Synthetic OTP" autocomplete="one-time-code" value="FAKE-OTP-027"><textarea aria-label="Host draft">Preserve local synthetic draft</textarea><script>window.hostKeys=[];document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){hostKeys.push({prevented:e.defaultPrevented,active:document.activeElement.tagName});if(!e.defaultPrevented){e.preventDefault();document.querySelector('input').focus();}}});</script>`,
  ),
);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = await mkdtemp(resolve(tmpdir(), "pd027-protected-native-"));
let context;
await rm(outputPrefix + "-stop", { force: true });
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: false,
    executablePath: chromium.executablePath(),
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  await worker.evaluate(() => {
    globalThis.native027Events = [];
    chrome.commands.onCommand.addListener((command) =>
      globalThis.native027Events.push({ command, time: Date.now() }),
    );
  });
  const page = await context.newPage();
  const origin = "chrome-extension://" + new URL(worker.url()).host;
  const devtools = await context.newCDPSession(page);
  let isolated;
  devtools.on("Runtime.executionContextCreated", ({ context }) => {
    if (context.origin === origin && context.auxData?.type === "isolated")
      isolated = context.id;
  });
  await devtools.send("Runtime.enable");
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.locator("#promptdeck-root").waitFor({ state: "attached" });
  if (isolated === undefined) throw Error("No isolated context");
  await devtools.send("Runtime.evaluate", {
    contextId: isolated,
    expression: `(()=>{const root=document.documentElement;for(const key of ['Reads','Copies','Usage','Opens','Loads'])root.dataset['protected'+key]='0';const prop=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');Object.defineProperty(HTMLInputElement.prototype,'value',{...prop,get(){if(this.type==='password'||/current-password|one-time-code/i.test(this.getAttribute('autocomplete')||''))root.dataset.protectedReads=String(+root.dataset.protectedReads+1);return prop.get.call(this)}});const actual=chrome.runtime.sendMessage.bind(chrome.runtime);chrome.runtime.sendMessage=(message,...rest)=>{const key={PROMPTS_LIST:'Loads',PROMPTS_RECORD_USAGE:'Usage',OPEN_OPTIONS:'Opens'}[message.type];if(key)root.dataset['protected'+key]=String(+root.dataset['protected'+key]+1);if(message.type==='OPEN_OPTIONS'){rest[0]?.({ok:true});return;}return actual(message,...rest);};Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{root.dataset.protectedCopies=String(+root.dataset.protectedCopies+1)}}});document.execCommand=()=>false;})()`,
  });
  await page.waitForTimeout(500);
  await devtools.send("Runtime.evaluate", {
    contextId: isolated,
    expression: `(()=>{for(const key of ['Reads','Copies','Usage','Opens','Loads'])document.documentElement.dataset['protected'+key]='0';})()`,
  });
  await page.bringToFront();
  console.log(
    JSON.stringify({
      ready: true,
      title,
      profile,
      source,
      revision,
      executable: chromium.executablePath(),
      url: page.url(),
    }),
  );
  for (let n = 0; n < 300; n++) {
    await new Promise((r) => setTimeout(r, 1000));
    const report = {
      evidenceType: "synthetic-native-CUA",
      title,
      profile,
      source,
      revision,
      commands: await worker.evaluate(() => chrome.commands.getAll()),
      events: await worker.evaluate(() => globalThis.native027Events),
      protectedFields: await page.evaluate(() => ({
        password: document.querySelector("input[type=password]").value,
        otp: document.querySelector("input[autocomplete=one-time-code]").value,
        counters: { ...document.documentElement.dataset },
      })),
      hostKeys: await page.evaluate(() => window.hostKeys),
      draft: await page.locator("textarea").inputValue(),
      active: await page.evaluate(
        () =>
          document.activeElement.getAttribute("aria-label") ||
          document.activeElement.id,
      ),
      pages: context.pages().map((p) => p.url()),
    };
    await writeFile(
      outputPrefix + "-live.json",
      JSON.stringify(report, null, 2),
    );
    try {
      await access(outputPrefix + "-stop");
      break;
    } catch {}
  }
} finally {
  await context?.close();
  await new Promise((r) => server.close(r));
  await rm(profile, { recursive: true, force: true });
}
