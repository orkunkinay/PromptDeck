import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { isDeepStrictEqual as equal } from "node:util";
const { chromium } = await import(
    pathToFileURL(path.resolve("node_modules/playwright-core/index.mjs"))
  ),
  extension = process.argv[2],
  cli = process.argv[3],
  output = process.argv[4],
  temp = await fs.mkdtemp(path.join(os.tmpdir(), "pd-export-independent-"));
let ctx;
const results = [];
try {
  ctx = await chromium.launchPersistentContext(path.join(temp, "profile"), {
    headless: true,
    executablePath: chromium.executablePath(),
    viewport: { width: 1280, height: 900 },
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  const sw =
      ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker")),
    url =
      "chrome-extension://" +
      new URL(sw.url()).host +
      "/src/options/index.html",
    p = await ctx.newPage(),
    peer = await ctx.newPage();
  p.setDefaultTimeout(5000);
  peer.setDefaultTimeout(5000);
  await p.addInitScript(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.exportIO = {
      original,
      type: null,
      mode: null,
      seen: 0,
      release: null,
    };
    chrome.runtime.sendMessage = (message, ...rest) => {
      const io = window.exportIO;
      if (io.mode && message.type === io.type) {
        const mode = io.mode;
        io.mode = null;
        io.seen++;
        const cb = typeof rest.at(-1) === "function" ? rest.at(-1) : null;
        if (mode === "error") {
          const response = {
            ok: false,
            error: "Synthetic export boundary read failed. Retry export.",
          };
          if (cb) {
            queueMicrotask(() => cb(response));
            return;
          }
          return Promise.resolve(response);
        }
        if (cb) {
          io.release = () => original(message, ...rest);
          return;
        }
        return new Promise((resolve) => {
          io.release = () => resolve(original(message, ...rest));
        });
      }
      return original(message, ...rest);
    };
  });
  await p.goto(url);
  const field = (page, name) => page.getByLabel(name, { exact: true });
  await field(p, "Prompt title").waitFor();
  const rt = async (m) =>
      JSON.parse(
        await p.evaluate(
          async (s) =>
            JSON.stringify(await window.exportIO.original(JSON.parse(s))),
          JSON.stringify(m),
        ),
      ),
    seed = (await rt({ type: "PROMPTS_LIST" })).data[0],
    initialSettings = (await rt({ type: "SETTINGS_GET" })).data,
    stamp = "2026-01-02T00:00:00Z",
    make = (id) => ({
      ...seed,
      id,
      command: "/" + id,
      title: "Saved " + id,
      aliases: ["/" + id + "-alias"],
      tags: ["synthetic"],
      description: "Independent export fixture",
      body: id + " second {{subject}}\r\n \t",
      defaultVersionId: "v2",
      versions: ["v1", "v2"].map((v, i) => ({
        ...seed.versions[0],
        id: v,
        promptId: id,
        label: "Saved " + v,
        content: id + (i ? " second" : " first") + " {{subject}}\r\n \t",
        createdAt: stamp,
        isDefault: i === 1,
      })),
      variables: {
        subject: {
          name: "subject",
          required: true,
          inputKind: "text",
          defaultValue: "Saved subject",
          recentValues: ["Saved recent"],
        },
      },
      variants: [
        {
          id: "variant-" + id,
          promptId: id,
          name: "Saved variant",
          suffix: "alt",
          content: "Variant saved\n",
          description: "",
          createdAt: stamp,
          updatedAt: stamp,
        },
      ],
      usageCount: 0,
      useCount: 0,
      hostUseStats: {},
      createdAt: stamp,
      updatedAt: stamp,
    }),
    a = make("export-a"),
    b = make("export-b"),
    state = async () => ({
      prompts: (await rt({ type: "PROMPTS_LIST" })).data,
      settings: (await rt({ type: "SETTINGS_GET" })).data,
    }),
    select = async (page, record) => {
      await page
        .getByRole("button", {
          name: record.title + " " + record.command,
          exact: true,
        })
        .click();
      await page.waitForFunction(
        (expected) =>
          document.querySelector('[aria-label="Prompt title"]').value ===
          expected,
        record.title,
      );
    },
    reset = async () => {
      await p.setViewportSize({ width: 1280, height: 900 });
      await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [a, b] });
      await rt({ type: "SETTINGS_SAVE", settings: initialSettings });
      await p.reload();
      await field(p, "Prompt title").waitFor();
      await select(p, a);
      await p.waitForTimeout(300);
    },
    capture = async () => ({
      title: await field(p, "Prompt title").inputValue(),
      body: await field(p, "Prompt content").inputValue(),
      default: await field(p, "Default value for subject").inputValue(),
      variant: await field(p, "Variant name").inputValue(),
      note: await field(p, "Changelog").inputValue(),
      minor: await field(p, "Minor edit without version").isChecked(),
      labels: await p
        .locator('input[aria-label$=" label"]')
        .evaluateAll((xs) =>
          xs.map((x) => [x.getAttribute("aria-label"), x.value]),
        ),
    }),
    dirty = async (prefix) => {
      await field(p, "Prompt title").fill(prefix + " title");
      await field(p, "Prompt content").fill(prefix + " {{subject}}");
      await field(p, "Default value for subject").fill(prefix + " default");
      await field(p, "Variant name").fill(prefix + " variant");
      await field(p, "Changelog").fill(prefix + " note");
      await field(p, "Minor edit without version").check();
    },
    markdown = (record) => {
      const yaml = (xs) =>
        xs.length ? xs.map((x) => "  - " + x).join("\n") : "[]";
      return [
        "---",
        "id: " + record.id,
        "command: " + record.command,
        "aliases:",
        yaml(record.aliases),
        "tags:",
        yaml(record.tags),
        "defaultVersionId: " + record.defaultVersionId,
        "---",
        "",
        "# " + record.title,
        "",
        record.versions.find((v) => v.id === record.defaultVersionId).content,
      ].join("\n");
    },
    button = (format) =>
      p.getByRole("button", {
        name: format === "json" ? "Export backup" : "Export selected Markdown",
        exact: true,
      });
  const downloads = [];
  p.on("download", (file) => downloads.push(file));
  const files = async (from) =>
      Promise.all(
        downloads.slice(from).map(async (d) => ({
          name: d.suggestedFilename(),
          text: await fs.readFile(await d.path(), "utf8"),
        })),
      ),
    activate = async (format, keyboard = false) => {
      const start = downloads.length;
      if (keyboard) await p.keyboard.press("Enter");
      else await button(format).click();
      await p.waitForTimeout(250);
      return files(start);
    },
    arm = async (mode, type) =>
      p.evaluate(
        ({ mode, type }) =>
          Object.assign(window.exportIO, {
            mode,
            type,
            seen: 0,
            release: null,
          }),
        { mode, type },
      ),
    release = async () => p.evaluate(() => window.exportIO.release?.()),
    seen = async () => p.evaluate(() => window.exportIO.seen);
  const roundtrip = async (file) => {
    const input = path.join(temp, "incoming.json"),
      library = path.join(temp, "roundtrip.json");
    await fs.rm(library, { force: true });
    await fs.writeFile(input, file.text);
    const run = (args) =>
        spawnSync(process.execPath, [cli, "--library", library, ...args], {
          encoding: "utf8",
          timeout: 5000,
        }),
      imported = run(["import", input, "--mode", "replace"]),
      exported = run(["export", "-"]);
    let actual;
    try {
      actual = JSON.parse(exported.stdout).data;
    } catch {}
    return {
      passed:
        imported.status === 0 &&
        exported.status === 0 &&
        equal(actual, JSON.parse(file.text).data),
      importStatus: imported.status,
      exportStatus: exported.status,
    };
  };
  await reset();
  await dirty("Local");
  await field(p, "v1 label").fill("Pending label");
  await p
    .getByRole("button", { name: "Set v1 as default version", exact: true })
    .click();
  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "Delete v2", exact: true }).click();
  const before = await capture(),
    savedBefore = await state(),
    json = await activate("json"),
    md = await activate("markdown"),
    after = await capture(),
    rtResult = json.length === 1 ? await roundtrip(json[0]) : null;
  results.push({
    name: "actual files use saved full history not six-field and rail proposals",
    passed:
      json.length === 1 &&
      equal(JSON.parse(json[0].text).data, savedBefore) &&
      md.length === 1 &&
      md[0].name === a.id + ".md" &&
      md[0].text === markdown(savedBefore.prompts.find((x) => x.id === a.id)) &&
      equal(before, after) &&
      equal(savedBefore, await state()) &&
      rtResult?.passed,
    observed: { before, after, json, md, savedBefore, roundtrip: rtResult },
  });
  for (const [format, type] of [
    ["json", "PROMPTS_LIST"],
    ["json", "SETTINGS_GET"],
    ["markdown", "PROMPTS_LIST"],
  ]) {
    await reset();
    await dirty("Failure");
    const before = await capture(),
      savedBefore = await state();
    await arm("error", type);
    const failed = await activate(format),
      errorBody = await p.locator("body").innerText(),
      afterError = await capture(),
      errorStyles = await p
        .getByText(/^(Backup|Markdown) export failed\./)
        .evaluateAll((elements) =>
          elements.map((element) => {
            const color = getComputedStyle(element).color,
              channels = color.match(/[\d.]+/g)?.map(Number) ?? [];
            return {
              className: element.className,
              color,
              warning:
                channels[0] > channels[1] + 10 &&
                channels[0] > channels[2] + 10,
            };
          }),
        ),
      errorVisibility = await p
        .getByText(/^(Backup|Markdown) export failed\./)
        .evaluateAll((elements) =>
          elements.map((element) => {
            const box = element.getBoundingClientRect(),
              hit = document.elementFromPoint(
                box.x + box.width / 2,
                box.y + box.height / 2,
              );
            return {
              text: element.textContent,
              x: box.x,
              y: box.y,
              width: box.width,
              height: box.height,
              visible:
                box.x >= 0 &&
                box.y >= 0 &&
                box.right <= innerWidth &&
                box.bottom <= innerHeight &&
                Boolean(hit && element.contains(hit)),
            };
          }),
        ),
      hit = await seen(),
      retried = await activate(format),
      savedAfter = await state(),
      valid = (files) =>
        files.length === 1 &&
        (format === "json"
          ? equal(JSON.parse(files[0].text).data, savedAfter)
          : files[0].text ===
            markdown(savedAfter.prompts.find((x) => x.id === a.id)));
    results.push({
      name: "read failure no file and explicit retry " + format + " " + type,
      passed:
        hit === 1 &&
        failed.length === 0 &&
        /failed|retry|could not/i.test(errorBody) &&
        errorStyles.some((value) => value.warning) &&
        errorVisibility.some((value) => value.visible) &&
        equal(before, afterError) &&
        equal(savedBefore, savedAfter) &&
        valid(retried),
      observed: {
        hit,
        failed,
        errorBody,
        errorStyles,
        errorVisibility,
        before,
        afterError,
        retried,
      },
    });
  }
  await reset();
  await arm("delay", "PROMPTS_LIST");
  const startA = downloads.length;
  await button("markdown").click();
  await p.waitForTimeout(100);
  const hitA = await seen();
  await select(p, b);
  await dirty("B later");
  const bBefore = await capture();
  await release();
  await p.waitForTimeout(250);
  const aFiles = await files(startA);
  results.push({
    name: "clicked saved A remains export target after selecting and editing B",
    passed:
      hitA === 1 &&
      aFiles.length === 1 &&
      aFiles[0].name === a.id + ".md" &&
      aFiles[0].text === markdown(a) &&
      equal(bBefore, await capture()),
    observed: { hitA, aFiles, bBefore, after: await capture() },
  });
  await reset();
  await arm("delay", "PROMPTS_LIST");
  const startMissing = downloads.length;
  await button("markdown").click();
  await p.waitForTimeout(100);
  const hitMissing = await seen();
  await peer.goto(url);
  await select(peer, a);
  peer.once("dialog", (d) => d.accept());
  await peer.getByRole("button", { name: "Delete", exact: true }).click();
  await p.waitForTimeout(250);
  await release();
  await p.waitForTimeout(250);
  const missingFiles = await files(startMissing),
    missingState = await state(),
    missingBody = await p.locator("body").innerText();
  results.push({
    name: "clicked A missing before authoritative read dispatch produces no fallback file",
    passed:
      hitMissing === 1 &&
      missingFiles.length === 0 &&
      !missingState.prompts.some((x) => x.id === a.id) &&
      /deleted|not found|no longer|could not|failed/i.test(missingBody),
    observed: { hitMissing, missingFiles, missingState, missingBody },
  });
  await reset();
  await dirty("Settings");
  const settingsDraft = await capture();
  await arm("delay", "SETTINGS_GET");
  const startSettings = downloads.length;
  await button("json").click();
  await p.waitForTimeout(100);
  const hitSettings = await seen(),
    newSettings = { ...initialSettings, theme: "dark", trigger: "@@" };
  await rt({ type: "SETTINGS_SAVE", settings: newSettings });
  await p.waitForTimeout(150);
  await release();
  await p.waitForTimeout(250);
  const settingsFiles = await files(startSettings),
    latestState = await state();
  results.push({
    name: "held settings read exports current stored settings without adopting editor",
    passed:
      hitSettings === 1 &&
      settingsFiles.length === 1 &&
      equal(JSON.parse(settingsFiles[0].text).data, latestState) &&
      latestState.settings.trigger === "@@" &&
      equal(settingsDraft, await capture()),
    observed: {
      hitSettings,
      settingsFiles,
      latestState,
      before: settingsDraft,
      after: await capture(),
    },
  });
  await reset();
  await p.setViewportSize({ width: 390, height: 844 });
  const disclosure = p.getByRole("button", {
    name: "Workspace & backups",
    exact: true,
  });
  await disclosure.focus();
  await p.keyboard.press("Enter");
  let tabs = 0;
  while (
    tabs < 8 &&
    !(await button("json").evaluate((el) => document.activeElement === el))
  ) {
    await p.keyboard.press("Tab");
    tabs++;
  }
  const keyboardReached = await button("json").evaluate(
      (el) => document.activeElement === el,
    ),
    keyboardBefore = await state(),
    narrow = await activate("json", true),
    narrowRound = narrow.length === 1 ? await roundtrip(narrow[0]) : null;
  results.push({
    name: "390px disclosure Tab and Enter produce exact saved backup",
    passed:
      keyboardReached &&
      tabs > 0 &&
      tabs <= 8 &&
      narrow.length === 1 &&
      equal(JSON.parse(narrow[0].text).data, keyboardBefore) &&
      equal(keyboardBefore, await state()) &&
      narrowRound?.passed,
    observed: { keyboardReached, tabs, narrow, roundtrip: narrowRound },
  });
  const sourceRevision = process.env.PROMPTDECK_EVAL_COMMIT;
  if (!/^[a-f0-9]{40}$/.test(sourceRevision || ""))
    throw new Error("Set PROMPTDECK_EVAL_COMMIT to the full source revision.");
  const source = path.resolve(extension, ".."),
    sourceHashes = {},
    distHashes = {};
  for (const relative of [
    "src/options/main.tsx",
    "src/options/PromptEditor.tsx",
    "src/options/Sidebar.tsx",
    "src/shared/runtime/sendMessage.ts",
    "src/shared/importExport/markdown.ts",
  ]) {
    sourceHashes[relative] = createHash("sha256")
      .update(await fs.readFile(path.join(source, relative)))
      .digest("hex");
  }
  for (const relative of [
    "manifest.json",
    "background/index.js",
    ...(await fs.readdir(path.join(extension, "assets")))
      .filter((name) => /^options-.*\.js$/.test(name))
      .map((name) => "assets/" + name),
  ]) {
    distHashes[relative] = createHash("sha256")
      .update(await fs.readFile(path.join(extension, relative)))
      .digest("hex");
  }
  const report = {
    sourceRevision,
    sourceHashes,
    distHashes,
    cliSha256: createHash("sha256")
      .update(await fs.readFile(cli))
      .digest("hex"),
    driverSha256: createHash("sha256")
      .update(await fs.readFile(new URL(import.meta.url)))
      .digest("hex"),
    nodeVersion: process.version,
    browserVersion: ctx.browser()?.version(),
    evidenceType:
      "Synthetic actual isolated browser downloads and CLI roundtrip; injected callback/Promise-aware fault/race transport",
    passed: results.filter((x) => x.passed).length,
    total: results.length,
    results,
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      passed: report.passed,
      total: report.total,
      failures: results.filter((x) => !x.passed).map((x) => x.name),
    }),
  );
} finally {
  await ctx?.close();
  await fs.rm(temp, { recursive: true, force: true });
}
