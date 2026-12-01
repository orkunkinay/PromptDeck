import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
const [sourceArg, revision, output = "/tmp/pd033-discovery.json"] = process.argv.slice(2);
if (!sourceArg || !revision) throw Error("Usage: node run.mjs <dist> <revision> [output-json]");
const source = resolve(sourceArg);
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(`<form><textarea aria-label="Synthetic host draft"></textarea><button>Submit</button></form><script>window.hostEvents=[];window.submits=0;document.querySelector('form').onsubmit=e=>{e.preventDefault();submits++};const field=document.querySelector('textarea');for(const kind of ['beforeinput','input'])field.addEventListener(kind,e=>hostEvents.push({kind,defaultPrevented:e.defaultPrevented,data:e.data,inputType:e.inputType}));<\/script>`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = await mkdtemp(resolve(tmpdir(), "pd033-discovery-"));
let context;
const results = [];
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), args: [`--disable-extensions-except=${source}`, `--load-extension=${source}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const manager = await context.newPage();
  manager.setDefaultTimeout(5e3);
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  await manager.goto(url);
  await manager.getByLabel("Prompt title", { exact: true }).waitFor();
  const runtime = (message) => manager.evaluate(async (message2) => {
    const r = await chrome.runtime.sendMessage(message2);
    if (!r.ok) throw Error(r.error);
    return r.data;
  }, message);
  const baseline = (await runtime({ type: "PROMPTS_LIST" }))[0];
  for (const scenario of ["abandoned-empty", "saved-body", "intentional-empty"]) {
    const previous = (await runtime({ type: "PROMPTS_LIST" })).map((p) => p.id);
    await manager.getByRole("button", { name: "New prompt", exact: true }).click();
    await manager.getByText("Created locally", { exact: true }).first().waitFor();
    const created = (await runtime({ type: "PROMPTS_LIST" })).find((p) => !previous.includes(p.id));
    if (!created) throw Error("No distinct newly created record");
    await manager.waitForFunction((title) => document.querySelector('[aria-label="Prompt title"]')?.value === title, created.title);
    if (scenario === "saved-body") {
      await manager.getByLabel("Prompt content", { exact: true }).fill("SAVED USEFUL TEXT");
      await manager.getByRole("button", { name: "Save", exact: true }).click();
      await manager.getByText("Saved locally", { exact: true }).first().waitFor();
    }
    if (scenario === "intentional-empty") {
      await manager.getByRole("button", { name: "Save", exact: true }).click();
      await manager.getByText("Saved locally", { exact: true }).first().waitFor();
    }
    await manager.getByRole("button", { name: `${baseline.title} ${baseline.command}`, exact: true }).click();
    await manager.reload();
    await manager.getByLabel("Prompt title", { exact: true }).waitFor();
    const before = (await runtime({ type: "PROMPTS_LIST" })).find((p) => p.id === created.id);
    await manager.getByLabel("Search prompts", { exact: true }).fill(created.command);
    await manager.getByRole("button", { name: `${created.title} ${created.command}`, exact: true }).waitFor();
    const host = await context.newPage();
    host.setDefaultTimeout(5e3);
    await host.goto(`http://127.0.0.1:${server.address().port}`);
    await host.locator("#promptdeck-root").waitFor({ state: "attached" });
    const field = host.getByLabel("Synthetic host draft");
    const prefix = "BEFORE\n", suffix = "\nAFTER";
    await field.fill(prefix + suffix);
    await field.evaluate((e, pos) => e.setSelectionRange(pos, pos), prefix.length);
    await host.keyboard.type(";;" + created.command.slice(1));
    await host.locator(".pd-title").filter({ hasText: created.title }).waitFor();
    const palette = await host.locator(".pd-root").innerText();
    const beforeInput = await field.inputValue();
    await host.keyboard.press("Enter");
    await host.waitForTimeout(200);
    const observed = await host.evaluate(() => {
      const field2 = document.querySelector("textarea");
      return { value: field2.value, caret: [field2.selectionStart, field2.selectionEnd], events: hostEvents, submits };
    });
    const after = (await runtime({ type: "PROMPTS_LIST" })).find((p) => p.id === created.id);
    results.push({ scenario, id: created.id, command: created.command, before, palette, beforeInput, observed, after });
    await host.close();
    await manager.getByLabel("Search prompts", { exact: true }).fill("");
  }
  const artifactPaths = ["manifest.json", "content/index.js", "background/index.js",
    ...(await readdir(resolve(source, "assets"))).filter(name => /^options-.*\.js$/.test(name)).map(name => "assets/" + name)];
  const artifacts = await Promise.all(artifactPaths.map(async path => ({ path,
    sha256: createHash("sha256").update(await readFile(resolve(source, path))).digest("hex") })));
  const report = { evidenceType: "synthetic-actual-extension-UI", source, revision,
    chromium: context.browser()?.version(), node: process.version, artifacts, results };
  console.log(JSON.stringify(report, null, 2));
  await writeFile(output, JSON.stringify(report, null, 2));
} finally {
  await context?.close();
  await new Promise((r) => server.close(r));
  await rm(profile, { recursive: true, force: true });
}
