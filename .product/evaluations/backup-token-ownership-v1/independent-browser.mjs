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
  const locals = [
      make("keeper", "/origin", ["/North"]),
      make("second", "/second", ["/south"]),
      make("sentinel", "/unrelated"),
    ],
    backup = {
      kind: "promptdeck.backup",
      schemaVersion: 1,
      appVersion: "0.1.0",
      exportedAt: "2026-01-02T00:00:00Z",
      data: {
        prompts: [make("incoming", "/NORTH"), make("addition", "/fresh-add")],
      },
    };
  for (const mode of ["Merge safely", "Merge and update"]) {
    await rt({ type: "PROMPTS_REPLACE_ALL", prompts: locals });
    await page.reload();
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    await page
      .locator("input[type=file]")
      .setInputFiles({
        name: "ownership.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(backup)),
      });
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    const text = await dialog.innerText();
    results.push({
      name: mode + " preview explains protected owner",
      passed:
        /Another local prompt already uses \/north/.test(text) &&
        /Both merge options skip/.test(text),
      observed: text,
    });
    await dialog.getByRole("button", { name: new RegExp(mode) }).click();
    await dialog
      .getByRole("button", { name: "Apply import", exact: true })
      .click();
    await dialog.waitFor({ state: "hidden" });
    const data = (await rt({ type: "PROMPTS_LIST" })).data,
      expected = ["addition", "keeper", "second", "sentinel"];
    const valid = (rows) =>
      JSON.stringify(rows.map((p) => p.id).sort()) ===
        JSON.stringify(expected) &&
      rows
        .filter((p) => p.id !== "addition")
        .every(
          (p) =>
            p.versions.find((v) => v.id === p.defaultVersionId).content ===
            "BODY " + p.id,
        );
    results.push({
      name: mode + " persists exact retained owners",
      passed: valid(data),
      observed: data.map((p) => ({
        id: p.id,
        command: p.command,
        aliases: p.aliases,
      })),
    });
    await page.reload();
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    const reload = (await rt({ type: "PROMPTS_LIST" })).data;
    results.push({
      name: mode + " survives reload",
      passed: valid(reload),
      observed: reload.map((p) => p.id),
    });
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
