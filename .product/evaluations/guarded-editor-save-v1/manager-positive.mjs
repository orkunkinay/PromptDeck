import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
const repo = path.resolve(process.argv[4] || process.cwd());
const { chromium } = await import(
  pathToFileURL(path.join(repo, "node_modules/playwright-core/index.mjs"))
);
const extension = path.resolve(process.argv[2]),
  output = path.resolve(process.argv[3]);
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(
  path.join(os.tmpdir(), "pd-refresh-independent-"),
);
let ctx;
const results = [];
try {
  ctx = await chromium.launchPersistentContext(profile, {
    executablePath:
      process.env.PROMPTDECK_CHROMIUM || chromium.executablePath(),
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const sw =
      ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker")),
    id = new URL(sw.url()).host,
    p = await ctx.newPage();
  const url = `chrome-extension://${id}/src/options/index.html`;
  p.setDefaultTimeout(5000);
  await p.goto(url);
  await p.getByLabel("Prompt title", { exact: true }).waitFor();
  const runtime = async (message) => {
    const response = await p.evaluate(
      (m) => chrome.runtime.sendMessage(m),
      message,
    );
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
  const saved = async () =>
    (await runtime({ type: "PROMPTS_LIST" })).find((x) => x.id === fixture.id);
  const prepare = async () => {
    await runtime({
      type: "PROMPTS_SAVE",
      prompt: fixture,
      minorEdit: true,
      content: fixture.body,
    });
    await p.reload();
    await p
      .getByRole("button", {
        name: "Independent baseline /independent-refresh",
        exact: true,
      })
      .click();
    await p.waitForTimeout(400);
  };
  const use = async (target = fixture.id) =>
    runtime({
      type: "PROMPTS_RECORD_USAGE",
      id: target,
      host: "independent.invalid",
    });
  const settings = async () => {
    const current = await runtime({ type: "SETTINGS_GET" });
    await runtime({
      type: "SETTINGS_SAVE",
      settings: {
        ...current,
        theme: current.theme === "dark" ? "light" : "dark",
      },
    });
  };
  const value = async (selector) => p.locator(selector).inputValue();
  const capture = async () => ({
    title: await p.getByLabel("Prompt title", { exact: true }).inputValue(),
    body: await value("textarea >> nth=0"),
    variant: await p.getByLabel("Variant name", { exact: true }).inputValue(),
    variantBody: await value("textarea >> nth=1"),
    defaultValue: (await p
      .getByPlaceholder("Default value metadata", { exact: true })
      .count())
      ? await p
          .getByPlaceholder("Default value metadata", { exact: true })
          .inputValue()
      : null,
    note: await p.getByLabel("Changelog", { exact: true }).inputValue(),
    minor: await p
      .getByLabel("Minor edit without version", { exact: true })
      .isChecked(),
  });
  const record = (name, passed, evidence) =>
    results.push({ name, passed, ...evidence });
  const externalUiSave = async () => {
    const other = await ctx.newPage();
    try {
      await other.goto(url);
      await other
        .getByRole("button", {
          name: "Independent baseline /independent-refresh",
          exact: true,
        })
        .click();
      await other.waitForTimeout(400);
      await other
        .getByLabel("Prompt title", { exact: true })
        .fill("External genuine edit");
      await other.locator("textarea").first().fill("External genuine content");
      await other
        .getByLabel("Minor edit without version", { exact: true })
        .check();
      await other.getByRole("button", { name: "Save", exact: true }).click();
      await other.getByText("Saved locally", { exact: true }).first().waitFor();
    } finally {
      await other.close();
    }
  };
  await prepare();
  await p.getByLabel("Prompt title",{exact:true}).fill("Normal first save");
  await p.getByLabel("Prompt content",{exact:true}).fill("Normal first {{subject}}");
  await p.getByRole("button",{name:"Save",exact:true}).click();
  await p.waitForTimeout(500);
  let persisted=await saved();
  record("normal editor save",persisted.title==="Normal first save" && persisted.versions.length===2,{persisted});
  await p.getByLabel("Prompt content",{exact:true}).fill("Normal second {{subject}}");
  await p.getByRole("button",{name:"Save",exact:true}).click();
  await p.waitForTimeout(500);
  persisted=await saved();
  record("subsequent acknowledged save",persisted.versions.length===3 && persisted.versions.at(-1).content==="Normal second {{subject}}",{persisted});
  await p.getByLabel("v1 label",{exact:true}).fill("Rail edited label");
  await p.getByRole("button",{name:"Save",exact:true}).click();
  await p.waitForTimeout(500);
  persisted=await saved();
  record("rail label keeps persisted baseline",persisted.versions[0].label==="Rail edited label",{persisted});
  await p.getByLabel("Set v1 as default version",{exact:true}).click();
  await p.getByLabel("Minor edit without version",{exact:true}).check();
  await p.getByRole("button",{name:"Save",exact:true}).click();
  await p.waitForTimeout(500);
  persisted=await saved();
  record("rail default save",persisted.defaultVersionId==="v1",{persisted});
  await p.getByLabel("Restore v2 as latest version",{exact:true}).click();
  await p.getByLabel("Minor edit without version",{exact:true}).check();
  await p.getByRole("button",{name:"Save",exact:true}).click();
  await p.waitForTimeout(500);
  persisted=await saved();
  record("rail restore save",persisted.versions.find(v=>v.id===persisted.defaultVersionId).content==="Normal first {{subject}}",{persisted});
  p.on("dialog",dialog=>dialog.accept());
  await p.getByLabel("Delete v1",{exact:true}).click();
  await p.getByLabel("Minor edit without version",{exact:true}).check();
  await p.getByRole("button",{name:"Save",exact:true}).click();
  await p.waitForTimeout(500);
  persisted=await saved();
  record("rail delete save",!persisted.versions.some(v=>v.id==="v1"),{persisted});
  await p.screenshot({ path: path.join(output, "final.png"), fullPage: true });
  const report = {
    kind: "synthetic-independent-refresh-holdouts-v1",
    extension,
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    results,
  };
  await fs.writeFile(
    path.join(output, "result.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await ctx?.close();
  await fs.rm(profile, { recursive: true, force: true });
}
