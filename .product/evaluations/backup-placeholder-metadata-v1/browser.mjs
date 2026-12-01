import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const extension = resolve(process.argv[2]);
const sourceRevision = process.argv[3];
const profile = await mkdtemp(
  resolve(tmpdir(), "promptdeck-backup-variables-"),
);
const timestamp = "2026-01-01T00:00:00.000Z";
const content = "Hello {{audience}}";
const local = {
  id: "template",
  title: "Synthetic template",
  command: "/template",
  aliases: [],
  tags: [],
  description: "",
  body: content,
  defaultVersionId: "v1",
  versions: [
    {
      id: "v1",
      promptId: "template",
      label: "Original",
      content,
      changelog: "",
      createdAt: timestamp,
      createdBy: "local user",
      isDefault: true,
    },
  ],
  variables: {
    audience: {
      name: "audience",
      required: true,
      defaultValue: "local",
      inputKind: "text",
    },
  },
  variants: [],
  createdAt: timestamp,
  updatedAt: timestamp,
  usageCount: 0,
};
const updated = structuredClone(local);
updated.variables.audience.defaultValue = "imported";
const additional = structuredClone(local);
additional.versions[0].isDefault = false;
additional.versions.push({
  ...local.versions[0],
  id: "v2",
  label: "Second",
  content: "Hello {{audience}} at {{place}}",
  isDefault: true,
});
additional.defaultVersionId = "v2";
additional.body = additional.versions[1].content;
additional.variables.place = {
  name: "place",
  required: true,
  inputKind: "text",
  defaultValue: "imported place",
};
const backup = (prompt) => ({
  kind: "promptdeck.backup",
  schemaVersion: 1,
  appVersion: "0.1.0",
  exportedAt: timestamp,
  data: { prompts: [prompt] },
});

let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
    viewport: { width: 1280, height: 900 },
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const manager = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const runtime = (message) =>
    page.evaluate((params) => chrome.runtime.sendMessage(params), message);
  const audience = page.getByLabel("Default value for audience", {
    exact: true,
  });
  const place = page.getByLabel("Default value for place", { exact: true });
  await page.goto(manager);
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  const results = [];
  for (const [scenario, incoming] of [
    ["default-only", updated],
    ["history-addition", additional],
  ]) {
    for (const mode of ["merge-safe", "merge-update"]) {
      const replaced = await runtime({
        type: "PROMPTS_REPLACE_ALL",
        prompts: [local],
      });
      if (!replaced.ok) throw new Error(replaced.error);
      await page.reload();
      await audience.waitFor();
      const before = await audience.inputValue();

      await page.locator('input[type="file"]').setInputFiles({
        name: "synthetic-placeholder-backup.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(backup(incoming))),
      });
      const dialog = page.getByRole("dialog");
      await dialog
        .getByText("synthetic-placeholder-backup.json", { exact: true })
        .waitFor();
      if (mode === "merge-update")
        await dialog.getByRole("button", { name: /Merge and update/ }).click();
      const count = (label) =>
        dialog.getByText(label, { exact: true }).locator("..").innerText();
      const conflictCount = Number(
        (await count("conflicts")).trim().split(/\s+/u)[0],
      );
      const mergedCount = Number(
        (await count("version merges")).trim().split(/\s+/u)[0],
      );
      await dialog
        .getByRole("button", { name: "Apply import", exact: true })
        .click();
      const feedback = page.getByText(/Import complete/).first();
      await feedback.waitFor();
      const receipt = await feedback.innerText();

      await page.reload();
      await audience.waitFor();
      const definitions = {
        audience: await audience.inputValue(),
        place: (await place.count()) ? await place.inputValue() : null,
      };
      const saved = (await runtime({ type: "PROMPTS_LIST" })).data[0];
      const history = scenario === "history-addition";
      const expectedAudience =
        !history && mode === "merge-update" ? "imported" : "local";
      const checks = {
        previewCounts:
          conflictCount === Number(!history) && mergedCount === Number(history),
        initialControl: before === "local",
        updatedEditor:
          definitions.audience === expectedAudience &&
          definitions.place === (history ? "imported place" : null),
        persistedVersions:
          saved.defaultVersionId === (history ? "v2" : "v1") &&
          saved.versions.length === (history ? 2 : 1),
        reportSkips:
          history || mode === "merge-update" || /1 skipped/u.test(receipt),
      };
      results.push({
        scenario,
        mode,
        checks,
        passed: Object.values(checks).every(Boolean),
        conflictCount,
        mergedCount,
        receipt,
        definitions,
      });
    }
  }
  console.log(
    JSON.stringify(
      {
        sourceRevision,
        evidenceType: "synthetic",
        passed: results.filter(({ passed }) => passed).length,
        total: results.length,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
