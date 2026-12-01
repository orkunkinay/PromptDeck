import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const source = resolve(process.argv[2] ?? process.cwd());
const { chromium } = await import(
  pathToFileURL(resolve(source, "node_modules/playwright-core/index.mjs"))
);
const profile = await mkdtemp(resolve(tmpdir(), "pd-popup-backup-"));
const dist = resolve(source, "dist");
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: chromium.executablePath(),
    headless: true,
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
    viewport: { width: 1200, height: 800 },
  });
  const worker =
    context.serviceWorkers()[0] ??
    (await context.waitForEvent("serviceworker"));
  const origin = `chrome-extension://${new URL(worker.url()).host}`;
  const popup = await context.newPage();
  popup.setDefaultTimeout(5000);
  await popup.goto(`${origin}/src/popup/index.html`);
  const triggerHintVisible = await popup
    .getByText("Type ;; in any textbox.")
    .isVisible();
  const open = context.waitForEvent("page");
  await popup.getByRole("button", { name: "Open manager" }).click();
  const manager = await open;
  manager.setDefaultTimeout(5000);
  await manager.getByLabel("Prompt title").waitFor();

  const downloadEvent = manager.waitForEvent("download");
  await manager
    .getByRole("button", { name: "Export backup", exact: true })
    .click();
  const download = await downloadEvent;
  const downloadBytes = await readFile(await download.path());
  const backup = JSON.parse(downloadBytes);
  const input = manager.locator("input[type=file]");
  const keyboardReachableImport = await input.evaluate(
    (field) => field.tabIndex >= 0 && field.getClientRects().length > 0,
  );
  const count = () =>
    manager.evaluate(
      async () =>
        (await chrome.runtime.sendMessage({ type: "PROMPTS_LIST" })).data
          .length,
    );
  const initialCount = await count();

  await input.setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from("{ invalid"),
  });
  await manager.waitForFunction(() =>
    /json|expected|unexpected|parse/i.test(
      document
        .querySelector("aside")
        .textContent.split("Delete all data")
        .at(-1),
    ),
  );
  const invalidFeedback = await manager
    .locator("aside")
    .first()
    .innerText()
    .then((text) => text.split("Delete all data").at(-1).trim());
  const countAfterInvalid = await count();

  await input.setInputFiles({
    name: "synthetic-backup.json",
    mimeType: "application/json",
    buffer: downloadBytes,
  });
  await manager.getByText("synthetic-backup.json").waitFor();
  await manager.getByRole("button", { name: /Replace all local data/ }).click();
  const apply = manager.getByRole("button", { name: "Apply import" });
  const replaceRequiresConfirmation = await apply.isDisabled();
  await manager.getByRole("button", { name: /Merge safely/ }).click();
  await apply.click();
  await manager.getByText(/Import complete:/).first().waitFor();

  console.log(
    JSON.stringify(
      {
        evidenceType: "synthetic",
        triggerHintVisible,
        managerOpenedFromPopup: true,
        exportPromptCount: backup.data.prompts.length,
        schemaVersion: backup.schemaVersion,
        keyboardReachableImport,
        invalidFeedback,
        countAfterInvalid,
        countAfterMerge: await count(),
        initialCount,
        replaceRequiresConfirmation,
      },
      null,
      2,
    ),
  );
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
