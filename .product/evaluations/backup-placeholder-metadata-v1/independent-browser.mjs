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
  const fixture = JSON.parse(
    await fs.readFile(
      new URL("./independent-fixtures.json", import.meta.url),
      "utf8",
    ),
  ).cases.find((f) => f.name === "new-history-authored-select");
  for (const mode of ["Merge safely", "Merge and update"]) {
    const local = {
      ...make("independent", "/independent"),
      title: "Independent",
      body: fixture.body,
      variables: fixture.local,
    };
    local.versions[0].content = fixture.body;
    const incoming = structuredClone(local);
    incoming.variables = fixture.incoming;
    incoming.versions[0].isDefault = false;
    incoming.versions.push({
      ...incoming.versions[0],
      id: "v2",
      content: fixture.addedContent,
      isDefault: true,
    });
    incoming.defaultVersionId = "v2";
    incoming.body = fixture.addedContent;
    const backup = {
      kind: "promptdeck.backup",
      schemaVersion: 1,
      appVersion: "0.1.0",
      exportedAt: "2026-01-02T00:00:00Z",
      data: { prompts: [incoming] },
    };
    await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [local] });
    await page.reload();
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    await page
      .locator("input[type=file]")
      .setInputFiles({
        name: "placeholder.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(backup)),
      });
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    const preview = await dialog.innerText();
    await dialog.getByRole("button", { name: new RegExp(mode) }).click();
    await dialog
      .getByRole("button", { name: "Apply import", exact: true })
      .click();
    await dialog.waitFor({ state: "hidden" });
    await page.reload();
    await page.getByLabel("Prompt title", { exact: true }).waitFor();
    const data = (await rt({ type: "PROMPTS_LIST" })).data[0],
      defaultField = page.getByRole("textbox", {
        name: "Default value for style",
        exact: true,
      }),
      kindField = page.getByRole("combobox", {
        name: "Input type for style",
        exact: true,
      });
    const visibleDefault = await defaultField.inputValue(),
      visibleKind = await kindField.inputValue();
    results.push({
      name: mode + " compatible metadata and rendered form",
      passed:
        data.versions.length === 2 &&
        data.variables.style.defaultValue === "expanded" &&
        data.variables.style.required === false &&
        data.variables.audience.recentValues[0] === "local-history" &&
        visibleDefault === "expanded" &&
        visibleKind === "select",
      observed: {
        preview,
        variables: data.variables,
        visibleDefault,
        visibleKind,
      },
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
