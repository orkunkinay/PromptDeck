import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const repo = resolve(process.argv[3] || process.cwd());
const { chromium } = await import(
  pathToFileURL(resolve(repo, "node_modules/playwright-core/index.mjs"))
);
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const root = resolve(process.argv[2]),
  dir = await mkdtemp(join(tmpdir(), "pd-draft-"));
let ctx;
try {
  ctx = await chromium.launchPersistentContext(dir, {
    executablePath:
      process.env.PROMPTDECK_CHROMIUM || chromium.executablePath(),
    headless: true,
    args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`],
  });
  const sw =
      ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker")),
    id = new URL(sw.url()).host,
    p = await ctx.newPage();
  await p.goto(`chrome-extension://${id}/src/options/index.html`);
  await p.getByLabel("Prompt title", { exact: true }).waitFor();
  await p.waitForTimeout(500);
  const runtime = async (message) =>
    p.evaluate((m) => chrome.runtime.sendMessage(m), message);
  for (let i = 0; i < 3; i++) {
    await p.getByRole("button", { name: "New prompt", exact: true }).click();
    await p.getByText("Created locally", { exact: true }).first().waitFor();
    const before = await p
      .getByLabel("Prompt title", { exact: true })
      .inputValue();
    await p.getByLabel("Prompt title", { exact: true }).fill(`Draft race ${i}`);
    await p.locator("textarea").first().fill(`UNSAVED BODY ${i}`);
    const immediate = {
      title: await p.getByLabel("Prompt title", { exact: true }).inputValue(),
      body: await p.locator("textarea").first().inputValue(),
    };
    await p.waitForTimeout(350);
    console.log(
      JSON.stringify({
        scenario: "create-reload",
        i,
        before,
        immediate,
        after: {
          title: await p
            .getByLabel("Prompt title", { exact: true })
            .inputValue(),
          body: await p.locator("textarea").first().inputValue(),
        },
        stored: (await runtime({ type: "PROMPTS_LIST" })).data
          .map((x) => ({ title: x.title, body: x.body }))
          .filter(
            (x) => x.title.startsWith("New") || x.title.startsWith("Draft"),
          ),
      }),
    );
    await p.waitForTimeout(1300);
  }
  for (const scenario of ["settings-refresh", "usage-refresh"]) {
    for (let i = 0; i < 3; i++) {
      await p
        .getByLabel("Prompt title", { exact: true })
        .fill(`Unsaved ${scenario} ${i}`);
      await p.locator("textarea").first().fill(`BODY ${scenario} ${i}`);
      const all = await runtime({ type: "PROMPTS_LIST" });
      if (scenario === "settings-refresh") {
        const s = await runtime({ type: "SETTINGS_GET" });
        await runtime({
          type: "SETTINGS_SAVE",
          settings: { ...s.data, theme: i % 2 ? "light" : "dark" },
        });
      } else {
        await runtime({
          type: "PROMPTS_RECORD_USAGE",
          id: all.data[0].id,
          host: "synthetic.invalid",
        });
      }
      await p.waitForTimeout(350);
      console.log(
        JSON.stringify({
          scenario,
          i,
          after: {
            title: await p
              .getByLabel("Prompt title", { exact: true })
              .inputValue(),
            body: await p.locator("textarea").first().inputValue(),
          },
          storedDraftCount: (
            await runtime({ type: "PROMPTS_LIST" })
          ).data.filter((x) => x.title.startsWith("Unsaved")).length,
        }),
      );
    }
  }
} finally {
  await ctx?.close();
  await rm(dir, { recursive: true, force: true });
}
