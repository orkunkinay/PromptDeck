import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "node:http";
const { chromium } = await import(
    pathToFileURL(path.resolve("node_modules/playwright-core/index.mjs"))
  ),
  extension = process.argv[2],
  output = process.argv[3],
  profile = await fs.mkdtemp(path.join(os.tmpdir(), "pd-protected-review-"));
let ctx;
const results = [];
const html =
  '<input id="ordinary" type="text"><input id="username" autocomplete="username"><input id="password" type="password" autocomplete="current-password"><input id="revealed" type="text" autocomplete="section-a CURRENT-PASSWORD"><input id="new" autocomplete="section-a shipping new-password"><input id="otp" autocomplete="section-a one-time-code"><div contenteditable="true"><input id="nested" type="password"></div><div id="open"></div><div id="closed-password"></div><div id="closed-text"></div><script>window.hostKeys=[];document.addEventListener("keydown",e=>{if(["Enter","Escape"].includes(e.key)||(e.ctrlKey&&e.key.toLowerCase()==="k")){hostKeys.push({key:e.key,ctrl:e.ctrlKey,prevented:e.defaultPrevented});if(e.ctrlKey)e.preventDefault();}});const fields=new Map();for(const [id,mode,type]of[["open","open","password"],["closed-password","closed","password"],["closed-text","closed","text"]]){const field=document.createElement("input");field.type=type;document.getElementById(id).attachShadow({mode}).append(field);fields.set(id,field);if(id==="open"){const ordinary=document.createElement("input");document.getElementById(id).shadowRoot.prepend(ordinary);fields.set("open-ordinary",ordinary);}}window.node=id=>fields.get(id)||document.getElementById(id);window.focusField=id=>window.node(id).focus();window.valueField=id=>window.node(id).value;</script>';
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
try {
  ctx = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const sw =
      ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker")),
    origin = "chrome-extension://" + new URL(sw.url()).host,
    manager = await ctx.newPage();
  await manager.goto(origin + "/src/options/index.html");
  await manager.getByLabel("Prompt title", { exact: true }).waitFor();
  const runtime = async (m) =>
    JSON.parse(
      await manager.evaluate(
        async (s) =>
          JSON.stringify(await chrome.runtime.sendMessage(JSON.parse(s))),
        JSON.stringify(m),
      ),
    );
  const seed = (await runtime({ type: "PROMPTS_LIST" })).data[0],
    id = "probe",
    fixture = {
      ...seed,
      id,
      title: "Synthetic protected probe",
      command: "/probe",
      aliases: [],
      variants: [],
      body: "SYNTHETIC INSERTED",
      versions: [
        {
          ...seed.versions[0],
          id: "v1",
          promptId: id,
          content: "SYNTHETIC INSERTED",
          isDefault: true,
        },
      ],
      defaultVersionId: "v1",
      variables: {},
      usageCount: 0,
      useCount: 0,
    };
  await runtime({ type: "PROMPTS_REPLACE_ALL", prompts: [fixture] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const devtools = await ctx.newCDPSession(page);
  let isolated;
  devtools.on("Runtime.executionContextsCleared", () => {
    isolated = undefined;
  });
  devtools.on("Runtime.executionContextCreated", ({ context }) => {
    if (context.origin === origin && context.auxData?.type === "isolated")
      isolated = context.id;
  });
  await devtools.send("Runtime.enable");
  const navigate = async () => {
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.locator("#promptdeck-root").waitFor({ state: "attached" });
    if (isolated === undefined) throw Error("No isolated extension context");
    const instrument = await devtools.send("Runtime.evaluate", {
      contextId: isolated,
      expression: `(()=>{const root=document.documentElement;root.dataset.reviewCopies="0";root.dataset.reviewReads="0";const property=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value");Object.defineProperty(HTMLInputElement.prototype,"value",{...property,get(){if(this.type==="password"||/(current-password|new-password|one-time-code)/i.test(this.getAttribute("autocomplete")||""))root.dataset.reviewReads=String(+root.dataset.reviewReads+1);return property.get.call(this);}});root.dataset.reviewUsage="0";root.dataset.reviewOpens="0";root.dataset.reviewLoads="0";const actual=chrome.runtime.sendMessage.bind(chrome.runtime);chrome.runtime.sendMessage=(m,callback)=>{if(m.type==="PROMPTS_LIST")root.dataset.reviewLoads=String(+root.dataset.reviewLoads+1);if(m.type==="PROMPTS_RECORD_USAGE")root.dataset.reviewUsage=String(+root.dataset.reviewUsage+1);if(m.type==="OPEN_OPTIONS"){root.dataset.reviewOpens=String(+root.dataset.reviewOpens+1);callback?.({ok:true});return;}return actual(m,callback);};Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>{root.dataset.reviewCopies=String(+root.dataset.reviewCopies+1);}}});document.execCommand=()=>false;})()`,
    });
    if (instrument.exceptionDetails)
      throw Error("Clipboard instrumentation failed");
    await page.waitForTimeout(150);
  };
  for (const field of [
    "ordinary",
    "username",
    "password",
    "revealed",
    "new",
    "otp",
    "nested",
    "open",
    "closed-password",
    "closed-text",
  ]) {
    await navigate();
    await page.evaluate((id) => window.focusField(id), field);
    await page.keyboard.type(";;probe");
    await page.waitForTimeout(100);
    const visible = await page.locator(".pd-root").isVisible(),
      before = await page.evaluate((id) => window.valueField(id), field);
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+k");
    await page.waitForTimeout(100);
    const observed = await page.evaluate(
      (id) => ({
        value: window.valueField(id),
        keys: hostKeys,
        copies: +document.documentElement.dataset.reviewCopies,
        reads: +document.documentElement.dataset.reviewReads,
        usage: +document.documentElement.dataset.reviewUsage,
        opens: +document.documentElement.dataset.reviewOpens,
        loads: +document.documentElement.dataset.reviewLoads,
      }),
      field,
    );
    const protectedField = [
        "password",
        "revealed",
        "new",
        "otp",
        "nested",
        "open",
      ].includes(field),
      opaqueUnknown = field === "closed-password";
    results.push({
      name: field,
      classification: opaqueUnknown
        ? "unobservable closed-root limitation"
        : protectedField
          ? "observable protected"
          : "positive control",
      passed: opaqueUnknown
        ? null
        : protectedField
          ? !visible &&
            before === ";;probe" &&
            observed.value === ";;probe" &&
            observed.usage === 0 &&
            observed.copies === 0 &&
            observed.reads === 0 &&
            observed.opens === 0 &&
            observed.loads === 0 &&
            observed.keys.some((k) => k.key === "Enter" && !k.prevented) &&
            observed.keys.some((k) => k.key === "Escape" && !k.prevented) &&
            observed.keys.some((k) => k.ctrl && !k.prevented)
          : visible &&
            observed.opens === 1 &&
            observed.usage === 1 &&
            (field === "closed-text"
              ? observed.copies === 1
              : observed.copies === 0 &&
                observed.value === "SYNTHETIC INSERTED"),
      visible,
      before,
      observed,
    });
  }
  await navigate();
  await page.locator("#ordinary").focus();
  await page.keyboard.type(";;probe");
  await page.locator(".pd-root").waitFor({ state: "visible" });
  await page.evaluate(() => window.focusField("password"));
  await page.keyboard.type(";;probe");
  await page.keyboard.press("Enter");
  const transition = await page.evaluate(() => ({
    value: window.valueField("password"),
    usage: +document.documentElement.dataset.reviewUsage,
    copies: +document.documentElement.dataset.reviewCopies,
  }));
  results.push({
    name: "ordinary palette to credential",
    passed:
      transition.value === ";;probe" &&
      transition.usage === 0 &&
      transition.copies === 0 &&
      !(await page.locator(".pd-root").isVisible()),
    observed: transition,
  });
  await navigate();
  await page.locator("#password").focus();
  await page.keyboard.type(";;probe");
  await page.evaluate(
    () => (document.getElementById("password").type = "text"),
  );
  await page.keyboard.press("a");
  const revealed = await page.evaluate(() => ({
    value: window.valueField("password"),
    usage: +document.documentElement.dataset.reviewUsage,
  }));
  results.push({
    name: "reveal marked password remains excluded",
    passed:
      !(await page.locator(".pd-root").isVisible()) &&
      revealed.value === ";;probea" &&
      revealed.usage === 0,
    observed: revealed,
  });
  await page.locator("#ordinary").focus();
  await page.keyboard.type(";;probe");
  results.push({
    name: "ordinary re-entry gets fresh palette",
    passed:
      (await page.locator(".pd-root").isVisible()) &&
      (await page.locator(".pd-title").textContent()) ===
        "Synthetic protected probe",
  });
  await navigate();
  await page.evaluate(() => window.focusField("open-ordinary"));
  await page.keyboard.type(";;probe");
  await page.locator(".pd-root").waitFor({ state: "visible" });
  await page.evaluate(() => window.focusField("open"));
  await page.waitForTimeout(100);
  results.push({
    name: "focus moves from text to credential within the same open shadow root",
    passed: !(await page.locator(".pd-root").isVisible()),
  });
  const report = {
    kind: "independent-protected-fields-v1",
    extension,
    passed: results.filter((r) => r.passed === true).length,
    total: results.filter((r) => r.passed !== null).length,
    results,
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await ctx?.close();
  await new Promise((r) => server.close(r));
  await fs.rm(profile, { recursive: true, force: true });
}
