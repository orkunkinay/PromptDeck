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
  profile = await fs.mkdtemp(
    path.join(os.tmpdir(), "pd-shortcut-independent-"),
  ),
  server = createServer((q, r) => {
    r.setHeader("Content-Type", "text/html");
    r.end(
      '<button id="outside">Outside</button><textarea aria-label="Synthetic draft">Keep surrounding draft</textarea><input aria-label="Host search"><script>window.host=[];document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){host.push({prevented:e.defaultPrevented,target:document.activeElement.tagName});if(!e.defaultPrevented){e.preventDefault();document.querySelector("input").focus();}}});</script>',
    );
  });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
let ctx;
const results = [];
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
  await manager.evaluate(async () => {
    const old = (await chrome.runtime.sendMessage({ type: "PROMPTS_LIST" }))
        .data[0],
      prompt = {
        ...old,
        id: "shortcut-probe",
        command: "/probe",
        title: "Shortcut probe",
        aliases: [],
        variants: [],
        variables: {},
        body: "INSERTED",
        versions: [
          {
            ...old.versions[0],
            id: "v1",
            promptId: "shortcut-probe",
            content: "INSERTED",
            isDefault: true,
          },
        ],
        defaultVersionId: "v1",
      };
    await chrome.runtime.sendMessage({
      type: "PROMPTS_REPLACE_ALL",
      prompts: [prompt],
    });
  });
  await manager.close();
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const closeManagers = async () => {
      for (const p of ctx.pages())
        if (p.url().includes("/src/options/")) await p.close();
    },
    opened = () =>
      ctx.pages().filter((p) => p.url().includes("/src/options/")).length,
    navigate = async () => {
      await closeManagers();
      await page.goto("http://127.0.0.1:" + server.address().port);
      await page.locator("#promptdeck-root").waitFor({ state: "attached" });
    },
    palette = async () => {
      await navigate();
      await page.getByLabel("Synthetic draft").fill(";;probe");
      await page.getByLabel("Synthetic draft").press("End");
      await page.keyboard.type(" ");
      await page.keyboard.press("Backspace");
      await page
        .locator(".pd-title")
        .filter({ hasText: "Shortcut probe" })
        .waitFor();
    };
  for (const focus of ["editable", "noneditable"])
    for (const chord of ["Control+k", "Meta+k"]) {
      await navigate();
      await (
        focus === "editable"
          ? page.getByLabel("Synthetic draft")
          : page.locator("#outside")
      ).focus();
      await page.keyboard.press(chord);
      await page.waitForTimeout(120);
      const observed = {
        host: await page.evaluate(() => window.host),
        draft: await page.getByLabel("Synthetic draft").inputValue(),
        searchFocused: await page
          .getByLabel("Host search")
          .evaluate((el) => document.activeElement === el),
        managers: opened(),
      };
      results.push({
        name: "closed " + focus + " " + chord,
        passed:
          observed.host.length === 1 &&
          !observed.host[0].prevented &&
          observed.searchFocused &&
          observed.draft === "Keep surrounding draft" &&
          observed.managers === 0,
        observed,
      });
    }
  for (const route of [
    "popup",
    "gear",
    "Control+e",
    "Meta+e",
    "Control+k",
    "Meta+k",
  ]) {
    if (route === "popup") {
      await closeManagers();
      await page.goto(origin + "/src/popup/index.html");
      await page
        .getByRole("button", { name: "Open manager", exact: true })
        .click();
    } else {
      await palette();
      if (route === "gear")
        await page
          .getByRole("button", {
            name: "Open PromptDeck settings",
            exact: true,
          })
          .click();
      else await page.keyboard.press(route);
    }
    await page.waitForTimeout(200);
    const observed = {
      managers: opened(),
      host: route === "popup" ? null : await page.evaluate(() => window.host),
    };
    results.push({
      name: "retained route " + route,
      passed:
        observed.managers === 1 &&
        (!route.endsWith("+k") ||
          (observed.host.length === 1 && observed.host[0].prevented)),
      observed,
    });
  }
  await palette();
  await page.keyboard.press("Enter");
  const inserted = await page.getByLabel("Synthetic draft").inputValue();
  results.push({
    name: "ordinary insertion",
    passed: inserted === "INSERTED",
    observed: inserted,
  });
  await palette();
  await page.keyboard.press("Escape");
  results.push({
    name: "Escape dismiss preserves literal draft",
    passed:
      !(await page.locator(".pd-root").isVisible()) &&
      (await page.getByLabel("Synthetic draft").inputValue()) === ";;probe",
  });
  const report = {
    kind: "independent-shortcut-protocol-v2",
    nativeCommandProof: false,
    extension,
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    results,
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      passed: report.passed,
      total: report.total,
      failures: results.filter((r) => !r.passed),
    }),
  );
} finally {
  await ctx?.close();
  await fs.rm(profile, { recursive: true, force: true });
  await new Promise((r) => server.close(r));
}
