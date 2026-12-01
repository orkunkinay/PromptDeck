import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const [extension, sourceRevision] = process.argv.slice(2);
const fixtures = JSON.parse(
  await readFile(new URL("./fixtures.json", import.meta.url), "utf8"),
);
const profile = await mkdtemp(resolve(tmpdir(), "pd-incoming-validation-"));
const sentinel = structuredClone(
  fixtures.find(({ name }) => name === "unique-control").backup.data.prompts[0],
);
Object.assign(sentinel, {
  id: "sentinel",
  title: "Sentinel",
  command: "/sentinel",
});
sentinel.versions[0].promptId = sentinel.id;
const snapshotKey = "promptdeck:last-pre-import-backup";
let context;

try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [
      `--disable-extensions-except=${resolve(extension)}`,
      `--load-extension=${resolve(extension)}`,
    ],
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(
    `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`,
  );
  const ready = () =>
    page.getByLabel("Prompt title", { exact: true }).waitFor();
  const runtime = (message) =>
    page.evaluate((params) => chrome.runtime.sendMessage(params), message);
  const getState = async () => ({
    prompts: (await runtime({ type: "PROMPTS_LIST" })).data,
    settings: (await runtime({ type: "SETTINGS_GET" })).data,
    snapshot: await page.evaluate(
      (key) => chrome.storage.local.get(key),
      snapshotKey,
    ),
  });
  await ready();
  await page.evaluate(
    (key) => chrome.storage.local.set({ [key]: "synthetic prior snapshot" }),
    snapshotKey,
  );
  const results = [];

  for (const name of [
    "primary-alias",
    "same-id-different-content",
    "unique-control",
  ]) {
    for (const mode of ["merge-safe", "merge-update", "replace"]) {
      const fixture = fixtures.find((candidate) => candidate.name === name);
      const badToken = name === "primary-alias" ? "/shared" : null;
      const badId = name === "same-id-different-content" ? "same" : null;
      const rejects = Boolean(badToken || badId);
      await runtime({ type: "PROMPTS_REPLACE_ALL", prompts: [sentinel] });
      await page.reload();
      await ready();
      const before = await getState();
      await page.locator('input[type="file"]').setInputFiles({
        name: name + ".json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(fixture.backup)),
      });
      const dialog = page.getByRole("dialog");
      const message = page
        .getByText(/this backup contains conflicting records/i)
        .first();
      await dialog.or(message).first().waitFor();
      const observer = (await message.isVisible())
        ? await message.innerText()
        : null;
      const previewVisible = await dialog.isVisible();
      const preview = await getState();
      let receipt = null;

      if (!rejects && previewVisible) {
        if (mode === "merge-update")
          await dialog
            .getByRole("button", { name: /Merge and update/ })
            .click();
        if (mode === "replace") {
          await dialog
            .getByRole("button", { name: /Replace all local data/ })
            .click();
          await dialog.getByPlaceholder("REPLACE").fill("REPLACE");
        }
        await dialog
          .getByRole("button", { name: "Apply import", exact: true })
          .click();
        const feedback = page.getByText(/Import complete/).first();
        await feedback.waitFor();
        receipt = await feedback.innerText();
      }
      await page.reload();
      await ready();
      const after = await getState();
      const afterIds = after.prompts.map(({ id }) => id).sort();
      const expectedIds = fixture.backup.data.prompts.map(({ id }) => id);
      if (mode !== "replace") expectedIds.push(sentinel.id);
      const check = {
        previewIsNonmutating:
          JSON.stringify(preview) === JSON.stringify(before),
        correctGate: rejects ? !previewVisible : previewVisible,
        actionableFeedback: rejects
          ? Boolean(
              observer?.includes("records 1 and 2") &&
                observer.includes(badToken ?? `ID "${badId}"`) &&
                observer.includes("Keep the original backup") &&
                observer.includes("separate copy"),
            )
          : Boolean(receipt),
        persistedState: rejects
          ? JSON.stringify(after) === JSON.stringify(before)
          : afterIds.join(",") === expectedIds.sort().join(","),
        existingSnapshotPreservedOnRejection: rejects
          ? after.snapshot[snapshotKey] === "synthetic prior snapshot"
          : after.snapshot[snapshotKey] !== "synthetic prior snapshot",
      };
      results.push({
        name,
        mode,
        passed: Object.values(check).every(Boolean),
        check,
        observer,
        receipt,
        afterIds,
      });
    }
  }
  console.log(
    JSON.stringify(
      {
        evidenceType: "synthetic",
        sourceRevision,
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
