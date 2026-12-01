import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
const { chromium } = await import(
    pathToFileURL(path.resolve("node_modules/playwright-core/index.mjs"))
  ),
  extension = process.argv[2],
  output = process.argv[3],
  profile = await fs.mkdtemp(path.join(os.tmpdir(), "pd-draft-independent-"));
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
    url = `chrome-extension://${new URL(sw.url()).host}/src/options/index.html`,
    p = await ctx.newPage(),
    peer = await ctx.newPage();
  p.setDefaultTimeout(5000);
  peer.setDefaultTimeout(5000);
  await p.goto(url);
  await p.getByLabel("Prompt title", { exact: true }).waitFor();
  const rt = async (m) =>
      JSON.parse(
        await p.evaluate(
          async (s) =>
            JSON.stringify(await chrome.runtime.sendMessage(JSON.parse(s))),
          JSON.stringify(m),
        ),
      ),
    seed = (await rt({ type: "PROMPTS_LIST" })).data[0],
    fixture = {
      ...seed,
      id: "draft-independent",
      command: "/draft-independent",
      title: "Draft baseline",
      aliases: [],
      tags: [],
      variants: [
        {
          id: "variant",
          promptId: "draft-independent",
          name: "Baseline variant",
          suffix: "alt",
          description: "",
          content: "Variant body",
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
      ],
      variables: {
        subject: {
          name: "subject",
          required: true,
          inputKind: "text",
          defaultValue: "reader",
        },
      },
      body: "Original {{subject}}",
      versions: [
        {
          ...seed.versions[0],
          id: "v1",
          promptId: "draft-independent",
          content: "Original {{subject}}",
          isDefault: true,
        },
      ],
      defaultVersionId: "v1",
      usageCount: 0,
      useCount: 0,
      hostUseStats: {},
      lastUsedAt: undefined,
    },
    field = (page, name) => page.getByLabel(name, { exact: true }),
    save = (page) => page.getByRole("button", { name: "Save", exact: true }),
    capture = async (page) => ({
      title: await field(page, "Prompt title").inputValue(),
      body: await field(page, "Prompt content").inputValue(),
      default: await field(page, "Default value for subject").inputValue(),
      variant: await field(page, "Variant name").inputValue(),
      note: await field(page, "Changelog").inputValue(),
      minor: await field(page, "Minor edit without version").isChecked(),
    }),
    dirty = async (page, prefix) => {
      await field(page, "Prompt title").fill(prefix + " title");
      await field(page, "Prompt content").fill(prefix + " {{subject}}");
      await field(page, "Default value for subject").fill(prefix + " default");
      await field(page, "Variant name").fill(prefix + " variant");
      await field(page, "Changelog").fill(prefix + " note");
      await field(page, "Minor edit without version").check();
    };
  const rows = async () => (await rt({ type: "PROMPTS_LIST" })).data,
    select = async (page, prompt) => {
      await page
        .getByRole("button", {
          name: prompt.title + " " + prompt.command,
          exact: true,
        })
        .click();
      await page.waitForFunction(
        ({ name, value }) =>
          document.querySelector('[aria-label="' + name + '"]')?.value ===
          value,
        { name: "Prompt title", value: prompt.title },
      );
    },
    same = (a, b) => JSON.stringify(a) === JSON.stringify(b),
    notice = () => p.getByRole("alert"),
    discard = () =>
      p.getByRole("button", { name: /Discard.*(continue|saved)/i }),
    peerDelete = async () => {
      await peer.goto(url);
      await select(peer, fixture);
      peer.once("dialog", (d) => d.accept());
      await peer.getByRole("button", { name: "Delete", exact: true }).click();
      await p.waitForTimeout(350);
    };
  await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [fixture, seed] });
  await p.reload();
  await select(p, fixture);
  await dirty(p, "Orphan");
  const draft = await capture(p);
  await p.evaluate(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (message, ...rest) => {
      if (message.type === "PROMPTS_SAVE") {
        window.releaseOrphanSave = () => {
          chrome.runtime.sendMessage = original;
          return original(message, ...rest);
        };
        return;
      }
      return original(message, ...rest);
    };
  });
  await save(p).click();
  await p.waitForFunction(() => typeof window.releaseOrphanSave === "function");
  await peerDelete();
  const deletedBeforeRelease = await rows();
  await p.evaluate(() => window.releaseOrphanSave());
  await p.waitForTimeout(250);
  const after = await capture(p),
    visible = await p.locator("body").innerText();
  results.push({
    name: "held guarded save cannot resurrect remote deletion or discard six fields",
    passed:
      same(draft, after) &&
      !deletedBeforeRelease.some((x) => x.id === fixture.id) &&
      same(deletedBeforeRelease, await rows()) &&
      (await save(p).isDisabled()) &&
      /deleted/i.test(visible) &&
      /still in this tab/i.test(visible),
    observed: {
      draft,
      after,
      visible,
      deletedBeforeRelease,
      afterRelease: await rows(),
    },
  });
  const raw = await p.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("PromptDeckDB");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result,
            read = db
              .transaction("prompts", "readonly")
              .objectStore("prompts")
              .getAll();
          read.onsuccess = () => {
            resolve(read.result);
            db.close();
          };
          read.onerror = () => reject(read.error);
        };
      }),
  );
  const downloading = p.waitForEvent("download");
  await p.getByRole("button", { name: "Export backup", exact: true }).click();
  const download = await downloading,
    backup = JSON.parse(await fs.readFile(await download.path(), "utf8"));
  results.push({
    name: "orphan absent from actual exported backup and serialized storage/saved surfaces",
    passed:
      !raw.some((x) => x.id === fixture.id) &&
      !backup.data.prompts.some((x) => x.id === fixture.id) &&
      backup.data.prompts.length === 1 &&
      (await p
        .getByRole("list", { name: "Saved prompt versions", exact: true })
        .count()) === 0 &&
      (await p
        .getByRole("button", { name: "Export selected Markdown", exact: true })
        .count()) === 0,
    observed: {
      storedIds: raw.map((x) => x.id),
      exportedIds: backup.data.prompts.map((x) => x.id),
      railCount: await p
        .getByRole("list", { name: "Saved prompt versions", exact: true })
        .count(),
      markdownCount: await p
        .getByRole("button", { name: "Export selected Markdown", exact: true })
        .count(),
    },
  });
  for (const leave of ["sidebar", "new"]) {
    await field(p, "Changelog").focus();
    await field(p, "Changelog").evaluate((el) => el.setSelectionRange(1, 4));
    const selection = await field(p, "Changelog").evaluate((el) => [
      el.selectionStart,
      el.selectionEnd,
    ]);
    p.once("dialog", (d) => d.dismiss());
    if (leave === "new")
      await p.getByRole("button", { name: "New prompt", exact: true }).click();
    else
      await p
        .getByRole("button", {
          name: seed.title + " " + seed.command,
          exact: true,
        })
        .click();
    await p.waitForTimeout(100);
    const afterCancel = await capture(p),
      afterSelection = await field(p, "Changelog").evaluate((el) => [
        el.selectionStart,
        el.selectionEnd,
      ]);
    results.push({
      name: "orphan " + leave + " Cancel preserves fields and selection",
      passed:
        same(draft, afterCancel) &&
        same(selection, afterSelection) &&
        (await save(p).isDisabled()) &&
        !(await rows()).some((x) => x.id === fixture.id),
      observed: { afterCancel, selection, afterSelection },
    });
  }
  await peer.goto(url);
  await select(peer, seed);
  await field(peer, "Prompt title").fill("Latest remaining record");
  await field(peer, "Prompt content").fill("Latest remaining body");
  await save(peer).click();
  await peer.getByText("Saved locally", { exact: true }).first().waitFor();
  await p.waitForTimeout(250);
  const latestBefore = await rows(),
    settingsBefore = (await rt({ type: "SETTINGS_GET" })).data;
  await discard().focus();
  await p.keyboard.press("Enter");
  await p.waitForTimeout(150);
  results.push({
    name: "keyboard discard reads late saved sibling without writing or ghost",
    passed:
      (await field(p, "Prompt title").inputValue()) ===
        "Latest remaining record" &&
      (await field(p, "Prompt content").inputValue()) ===
        "Latest remaining body" &&
      same(latestBefore, await rows()) &&
      same(settingsBefore, (await rt({ type: "SETTINGS_GET" })).data) &&
      (await discard().count()) === 0,
    observed: {
      latestBefore,
      after: await rows(),
      title: await field(p, "Prompt title").inputValue(),
    },
  });
  for (const dirtyOwn of [false, true]) {
    await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [fixture, seed] });
    await p.reload();
    await select(p, fixture);
    if (dirtyOwn) await dirty(p, "Own");
    p.once("dialog", (d) => d.accept());
    await p.getByRole("button", { name: "Delete", exact: true }).click();
    await p.waitForTimeout(150);
    results.push({
      name:
        "own confirmed Delete " +
        (dirtyOwn ? "dirty" : "clean") +
        " completes intentionally",
      passed:
        !(await rows()).some((x) => x.id === fixture.id) &&
        (await field(p, "Prompt title").inputValue()) === seed.title &&
        (await discard().count()) === 0,
      observed: {
        ids: (await rows()).map((x) => x.id),
        title: await field(p, "Prompt title").inputValue(),
      },
    });
  }
  for (const leave of ["sidebar", "new"]) {
    await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [fixture, seed] });
    await p.reload();
    await select(p, fixture);
    await dirty(p, "Leave");
    await peerDelete();
    const beforeLeave = await rows();
    p.once("dialog", (d) => d.accept());
    if (leave === "new")
      await p.getByRole("button", { name: "New prompt", exact: true }).click();
    else
      await p
        .getByRole("button", {
          name: seed.title + " " + seed.command,
          exact: true,
        })
        .click();
    await p.waitForTimeout(200);
    const remaining = await rows(),
      current = await field(p, "Prompt title").inputValue();
    results.push({
      name:
        "orphan " + leave + " explicit discard proceeds without resurrection",
      passed:
        !remaining.some((x) => x.id === fixture.id) &&
        (await discard().count()) === 0 &&
        (leave === "new"
          ? remaining.length === 2 &&
            remaining.some((x) => x.id !== seed.id && x.title === current)
          : same(beforeLeave, remaining) && current === seed.title),
      observed: { remainingIds: remaining.map((x) => x.id), current },
    });
  }
  await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [fixture] });
  await p.reload();
  await select(p, fixture);
  await dirty(p, "Last");
  const lastBefore = await capture(p);
  await peerDelete();
  const retainedLast = await capture(p);
  results.push({
    name: "only record dirty deletion retains six values without serialized record",
    passed: same(lastBefore, retainedLast) && (await rows()).length === 0,
    observed: { lastBefore, retainedLast, rows: await rows() },
  });
  await discard().focus();
  await p.keyboard.press("Enter");
  await p.waitForTimeout(150);
  results.push({
    name: "only record explicit discard reaches real empty state",
    passed:
      (await field(p, "Prompt title").count()) === 0 &&
      (await rows()).length === 0,
    observed: {
      editorCount: await field(p, "Prompt title").count(),
      rows: await rows(),
    },
  });
  await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [seed] });
  await p.reload();
  await p.getByRole("button", { name: "New prompt", exact: true }).click();
  await p.waitForTimeout(200);
  const created = (await rows()).find((record) => record.id !== seed.id);
  await field(p, "Prompt content").fill("Recent {{subject}}");
  await p.getByRole("button", { name: "Add variant", exact: true }).click();
  await dirty(p, "Recent");
  const recentBefore = await capture(p);
  await peer.goto(url);
  await select(peer, created);
  peer.once("dialog", (dialog) => dialog.accept());
  await peer.getByRole("button", { name: "Delete", exact: true }).click();
  await p.waitForTimeout(350);
  const recentAfter = await capture(p);
  results.push({
    name: "actual newly created draft remains after peer deletion",
    passed:
      same(recentBefore, recentAfter) &&
      !(await rows()).some((record) => record.id === created.id) &&
      (await save(p).isDisabled()),
    observed: {
      createdId: created.id,
      recentBefore,
      recentAfter,
      remaining: await rows(),
    },
  });
  await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [fixture, seed] });
  await p.reload();
  await select(p, fixture);
  const originalFields = await capture(p);
  await dirty(p, "Reverted orphan");
  await peerDelete();
  await field(p, "Prompt title").fill(originalFields.title);
  await field(p, "Prompt content").fill(originalFields.body);
  await field(p, "Default value for subject").fill(originalFields.default);
  await field(p, "Variant name").fill(originalFields.variant);
  await field(p, "Changelog").fill(originalFields.note);
  await field(p, "Minor edit without version").setChecked(originalFields.minor);
  const revertedStatus = await p.locator("main header").innerText();
  results.push({
    name: "reverting all orphan inputs cannot silently abandon explicit recovery",
    passed:
      /Unsaved changes/.test(revertedStatus) &&
      (await field(p, "Prompt title").inputValue()) === fixture.title &&
      (await save(p).isDisabled()) &&
      (await discard().count()) === 1 &&
      !(await rows()).some((record) => record.id === fixture.id),
    observed: {
      revertedStatus,
      title: await field(p, "Prompt title").inputValue(),
      saveDisabled: await save(p).isDisabled(),
      recoveryActions: await discard().count(),
      remaining: await rows(),
    },
  });
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 375, height: 667 },
  ]) {
    await p.setViewportSize(viewport);
    await rt({ type: "PROMPTS_REPLACE_ALL", prompts: [fixture, seed] });
    await p.reload();
    await select(p, fixture);
    await dirty(p, "Narrow");
    await field(p, "Changelog").focus();
    const before = await capture(p);
    await peerDelete();
    const focus = await field(p, "Changelog").evaluate(
        (el) => document.activeElement === el,
      ),
      focusBox = await field(p, "Changelog").boundingBox(),
      alertBox = await notice().boundingBox(),
      actionBox = await discard().boundingBox(),
      onScreen = (b) =>
        b &&
        b.y >= 0 &&
        b.y + b.height <= viewport.height + 1 &&
        b.x >= 0 &&
        b.x + b.width <= viewport.width + 1;
    results.push({
      name: "orphan notice and focused input usable " + viewport.width,
      passed:
        same(before, await capture(p)) &&
        focus &&
        onScreen(actionBox) &&
        onScreen(alertBox) &&
        onScreen(focusBox) &&
        (focusBox.y >= alertBox.y + alertBox.height ||
          focusBox.y + focusBox.height <= alertBox.y),
      observed: {
        viewport,
        focus,
        focusBox,
        alertBox,
        actionBox,
        body: await p.locator("body").innerText(),
      },
    });
    await p.screenshot({
      path: output.replace(".json", "-" + viewport.width + ".png"),
      fullPage: false,
    });
  }
  const sourceRevision = process.env.PROMPTDECK_EVAL_COMMIT;
  if (!/^[a-f0-9]{40}$/.test(sourceRevision || "")) {
    throw new Error(
      "Set PROMPTDECK_EVAL_COMMIT to the full frozen source revision.",
    );
  }
  const source = path.resolve(extension, "..");
  const sourceHashes = {};
  for (const relative of [
    "src/options/main.tsx",
    "src/options/PromptEditor.tsx",
    "src/options/Sidebar.tsx",
    "src/shared/storage/promptRepository.ts",
    "src/shared/runtime/sendMessage.ts",
  ]) {
    sourceHashes[relative] = createHash("sha256")
      .update(await fs.readFile(path.join(source, relative)))
      .digest("hex");
  }
  const distHashes = {};
  for (const relative of [
    "manifest.json",
    "background/index.js",
    "content/index.js",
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
    driverSha256: createHash("sha256")
      .update(await fs.readFile(new URL(import.meta.url)))
      .digest("hex"),
    sourceProvenance:
      "Caller-specified tracked archive; source and production artifact hashes recorded independently.",
    evidenceType:
      "Synthetic actual isolated Chromium; controlled runtime delivery delay; no real clipboard or user library.",
    nodeVersion: process.version,
    browserVersion: ctx.browser()?.version(),
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    results,
  };
  await fs.writeFile(output, JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      passed: report.passed,
      total: report.total,
      failures: results.filter((r) => !r.passed).map((r) => r.name),
    }),
  );
} finally {
  await ctx?.close();
  await fs.rm(profile, { recursive: true, force: true });
}
