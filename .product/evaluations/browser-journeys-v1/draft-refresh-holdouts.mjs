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
  await p
    .getByLabel("Variant name", { exact: true })
    .fill("Unsaved independent variant");
  await p.locator("textarea").nth(1).fill("Unsaved alternative body");
  await use();
  await p.waitForTimeout(400);
  let observed = await capture();
  record(
    "variant-only survives usage",
    observed.variant === "Unsaved independent variant" &&
      observed.variantBody === "Unsaved alternative body",
    { observed },
  );
  await prepare();
  await p
    .getByPlaceholder("Default value metadata", { exact: true })
    .fill("Unsaved default");
  await settings();
  await p.waitForTimeout(400);
  observed = await capture();
  record(
    "placeholder-only survives settings",
    observed.defaultValue === "Unsaved default",
    { observed },
  );
  await prepare();
  await p
    .getByLabel("Changelog", { exact: true })
    .fill("Independent version note");
  await p.getByLabel("Minor edit without version", { exact: true }).check();
  await use();
  await p.waitForTimeout(400);
  observed = await capture();
  record(
    "note and minor choice survive usage",
    observed.note === "Independent version note" && observed.minor,
    { observed },
  );
  await prepare();
  await p
    .getByLabel("Prompt title", { exact: true })
    .fill("Independent edited title");
  await p.locator("textarea").first().fill("Independent edited {{subject}}");
  await p
    .getByPlaceholder("Default value metadata", { exact: true })
    .fill("Retained metadata");
  await p.getByLabel("Variant name", { exact: true }).fill("Retained variant");
  await p.getByLabel("Changelog", { exact: true }).fill("Retained note");
  await use();
  await use();
  await p.waitForTimeout(400);
  const refreshed = await saved();
  observed = await capture();
  const editedUsageDisplay = (await p.locator("body").innerText()).includes(
    "2 uses",
  );
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.waitForTimeout(500);
  const persisted = await saved();
  record(
    "draft save retains edits and refreshed usage",
    editedUsageDisplay &&
      persisted.title === "Independent edited title" &&
      persisted.versions.find((v) => v.id === persisted.defaultVersionId)
        .content === "Independent edited {{subject}}" &&
      persisted.variables.subject.defaultValue === "Retained metadata" &&
      persisted.variants[0].name === "Retained variant" &&
      persisted.versions.some((v) => v.changelog === "Retained note") &&
      persisted.usageCount === refreshed.usageCount &&
      persisted.useCount === refreshed.useCount &&
      JSON.stringify(persisted.hostUseStats) ===
        JSON.stringify(refreshed.hostUseStats),
    {
      observed,
      editedUsageDisplay,
      refreshedUsage: {
        usageCount: refreshed.usageCount,
        useCount: refreshed.useCount,
        hostUseStats: refreshed.hostUseStats,
      },
      persisted,
    },
  );
  await p.reload();
  await p.getByLabel("Prompt title", { exact: true }).waitFor();
  record(
    "saved draft persists after reload",
    (await p.getByLabel("Prompt title", { exact: true }).inputValue()) ===
      "Independent edited title",
    { title: await p.getByLabel("Prompt title", { exact: true }).inputValue() },
  );
  await prepare();
  await externalUiSave();
  await p.waitForTimeout(400);
  observed = await capture();
  record(
    "clean same-prompt substantive refresh",
    observed.title === "External genuine edit" &&
      observed.body === "External genuine content",
    { observed },
  );
  await prepare();
  await p
    .getByLabel("Prompt title", { exact: true })
    .fill("Switching unsaved draft");
  await p
    .getByRole("button", {
      name: new RegExp(seed.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    })
    .first()
    .click();
  await p.waitForTimeout(100);
  record(
    "intentional selection displays chosen prompt",
    (await p.getByLabel("Prompt title", { exact: true }).inputValue()) ===
      seed.title,
    {
      expected: seed.title,
      actual: await p.getByLabel("Prompt title", { exact: true }).inputValue(),
    },
  );
  await prepare();
  await p.getByLabel("Prompt title", { exact: true }).fill("Unaffected draft");
  await use(seed.id);
  await p.waitForTimeout(400);
  observed = await capture();
  record(
    "other prompt usage preserves selected draft",
    observed.title === "Unaffected draft",
    { observed },
  );
  await prepare();
  await use();
  await p.waitForTimeout(400);
  const bodyText = await p.locator("body").innerText();
  record("clean editor displays refreshed usage", bodyText.includes("1 use"), {
    usageDisplayFound: bodyText.includes("1 use"),
    storedUsage: (await saved()).usageCount,
  });
  await prepare();
  await p
    .getByLabel("Prompt title", { exact: true })
    .fill("Concurrent unsaved draft");
  const remote = await saved();
  await runtime({
    type: "PROMPTS_SAVE",
    prompt: { ...remote, title: "Concurrent stored edit" },
    content: "Concurrent remote body",
    minorEdit: true,
  });
  await p.waitForTimeout(400);
  observed = await capture();
  record(
    "documented genuine concurrent-edit boundary",
    observed.title === "Concurrent stored edit" &&
      observed.body === "Concurrent remote body",
    {
      classification:
        "known boundary, draft replaced by genuine external authoring edit",
      observed,
    },
  );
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
