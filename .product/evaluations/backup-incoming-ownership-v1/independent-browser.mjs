import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
const { chromium } = await import(
    pathToFileURL(path.resolve("node_modules/playwright-core/index.mjs"))
  ),
  extension = process.argv[2],
  output = process.argv[3],
  profile = await fs.mkdtemp(path.join(os.tmpdir(), "pd-owner-ui-"));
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
    page = await ctx.newPage();
  page.setDefaultTimeout(6000);
  page.on("filechooser", () => {});
  await page.goto(
    `chrome-extension://${new URL(sw.url()).host}/src/options/index.html`,
  );
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  const rt = async (m) =>
      JSON.parse(
        await page.evaluate(
          async (s) =>
            JSON.stringify(await chrome.runtime.sendMessage(JSON.parse(s))),
          JSON.stringify(m),
        ),
      ),
    seed = (await rt({ type: "PROMPTS_LIST" })).data[0];
  const make = (id, command, aliases = []) => ({
    ...seed,
    id,
    title: id,
    command,
    aliases,
    body: "BODY " + id,
    defaultVersionId: "v1",
    versions: [
      {
        ...seed.versions[0],
        id: "v1",
        promptId: id,
        content: "BODY " + id,
        isDefault: true,
      },
    ],
    variables: {},
    variants: [],
  });
  const locals = [make("sentinel", "/sentinel")],
    settings = (await rt({ type: "SETTINGS_GET" })).data,
    wrap = (prompts) => ({
      kind: "promptdeck.backup",
      schemaVersion: 0,
      appVersion: "0.1.0",
      exportedAt: "2026-01-02T00:00:00Z",
      data: {
        prompts,
        settings: {
          ...settings,
          theme: settings.theme === "dark" ? "light" : "dark",
        },
      },
    });
  const same = make("one", "/Alpha", ["alpha", "/ALPHA", "/echo", "ECHO"]),
    two = make("two", "/beta", ["ECHO"]);
  for (const [name, prompts, bad] of [
    ["legacy crossalias", [same, two], true],
    ["legacy identicalID", [same, structuredClone(same)], true],
    ["valid repetitions", [same, { ...two, aliases: ["/other"] }], false],
  ]) {
    await rt({ type: "PROMPTS_REPLACE_ALL", prompts: locals });
    await rt({ type: "SETTINGS_SAVE", settings });
    await page.reload();
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    const before = JSON.stringify((await rt({ type: "PROMPTS_LIST" })).data),
      settingsBefore = JSON.stringify(
        (await rt({ type: "SETTINGS_GET" })).data,
      );
    await page
      .locator("input[type=file]")
      .setInputFiles({
        name: "incoming.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(wrap(prompts))),
      });
    await page.waitForTimeout(150);
    if (bad) {
      const body = await page.locator("body").innerText(),
        visibleDialogs = await page.getByRole("dialog").count(),
        after = JSON.stringify((await rt({ type: "PROMPTS_LIST" })).data),
        settingsAfter = JSON.stringify(
          (await rt({ type: "SETTINGS_GET" })).data,
        );
      await page.reload();
      await page.getByLabel("Prompt title", { exact: true }).waitFor();
      const reloaded = JSON.stringify(
        (await rt({ type: "PROMPTS_LIST" })).data,
      );
      results.push({
        name,
        passed:
          visibleDialogs === 0 &&
          !(await page
            .getByRole("button", { name: "Apply import", exact: true })
            .count()) &&
          before === after &&
          before === reloaded &&
          settingsBefore === settingsAfter &&
          /1/.test(body) &&
          /2/.test(body) &&
          /original|copy/i.test(body),
        observed: {
          body,
          visibleDialogs,
          unchanged: before === after,
          reloaded: before === reloaded,
          settingsUnchanged: settingsBefore === settingsAfter,
        },
      });
    } else {
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await dialog
        .getByRole("button", { name: "Apply import", exact: true })
        .click();
      await dialog.waitFor({ state: "hidden" });
      const rows = (await rt({ type: "PROMPTS_LIST" })).data;
      results.push({
        name,
        passed:
          rows.length === 3 &&
          rows.find((p) => p.id === "one").aliases.length === 4,
        observed: rows.map((p) => ({ id: p.id, aliases: p.aliases })),
      });
    }
  }

  const report = {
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
}
