import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const extension = resolve(process.argv[2]);
const revision = process.argv[3] || null;
const profile = await mkdtemp(
  resolve(tmpdir(), "promptdeck-backup-ownership-"),
);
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
  const ready = () =>
    page.getByLabel("Prompt title", { exact: true }).waitFor();
  const runtime = (message) =>
    page.evaluate((params) => chrome.runtime.sendMessage(params), message);
  await page.goto(manager);
  await ready();

  const seeded = await runtime({ type: "PROMPTS_LIST" });
  const owner = seeded.data.find((prompt) => prompt.aliases.includes("/paper"));
  if (!owner) throw new Error("The alias control is missing");
  const makePrompt = (id, command, title) => ({
    ...owner,
    id,
    command,
    title,
    aliases: [],
    variants: [],
    versions: [
      {
        ...owner.versions[0],
        id: "v1",
        promptId: id,
        content: title,
        isDefault: true,
      },
    ],
    defaultVersionId: "v1",
    body: title,
    variables: {},
    usageCount: 0,
  });
  const contender = makePrompt(
    "alias-contender",
    "/paper",
    "Synthetic contender",
  );
  const peer = makePrompt(
    "independent-peer",
    "/only-in-backup",
    "Synthetic independent peer",
  );
  const backup = {
    kind: "promptdeck.backup",
    schemaVersion: 1,
    appVersion: "0.1.0",
    exportedAt: "2026-01-01T00:00:00.000Z",
    data: { prompts: [contender, peer] },
  };

  const results = [];
  for (const mode of ["merge-safe", "merge-update"]) {
    await runtime({ type: "PROMPTS_REPLACE_ALL", prompts: seeded.data });
    await page.reload();
    await ready();
    await page.locator('input[type="file"]').setInputFiles({
      name: "synthetic-collision.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });
    const dialog = page.getByRole("dialog");
    await dialog
      .getByText("synthetic-collision.json", { exact: true })
      .waitFor();
    if (mode === "merge-update") {
      await dialog.getByRole("button", { name: /Merge and update/ }).click();
    }
    const conflictCount = await dialog
      .getByText("conflicts", { exact: true })
      .locator("..")
      .innerText();
    const preview = await dialog.innerText();
    await dialog
      .getByRole("button", { name: "Apply import", exact: true })
      .click();
    const feedback = page.getByText(/Import complete/).first();
    await feedback.waitFor();
    const outcome = await feedback.innerText();
    await page.reload();
    await ready();
    const restored = (await runtime({ type: "PROMPTS_LIST" })).data;
    const owners = restored.filter((prompt) =>
      [prompt.command, ...prompt.aliases].includes("/paper"),
    );
    const persisted = [owner.id, contender.id, peer.id].map((id) => ({
      id,
      title: restored.find((prompt) => prompt.id === id)?.title ?? null,
    }));
    const checks = {
      previewShowsOneConflict: conflictCount.trim().startsWith("1"),
      describesContestedAddress:
        preview.includes("/paper") && /skip/iu.test(preview),
      outcomeReportsSkip: /1 (?:conflicts? )?skipped|skipped 1/iu.test(outcome),
      retainsLocalOwner:
        owners.length === 1 &&
        owners[0].id === owner.id &&
        owners[0].versions[0].content === owner.versions[0].content,
      keepsIndependentAddition: persisted[2].title === peer.title,
      excludesContender: persisted[1].title === null,
    };
    results.push({
      mode,
      passed: Object.values(checks).every(Boolean),
      checks,
      conflictCount,
      outcome,
      persisted,
      ownerCount: owners.length,
    });
  }
  console.log(
    JSON.stringify(
      {
        evidenceType: "synthetic",
        revision,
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
