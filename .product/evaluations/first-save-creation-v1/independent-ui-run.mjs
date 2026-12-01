import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { isDeepStrictEqual as equal } from "node:util";
const { chromium } = await import(
    pathToFileURL(path.resolve("node_modules/playwright-core/index.mjs"))
  ),
  dist = process.argv[2],
  output = process.argv[3],
  temporary = await fs.mkdtemp(
    path.join(os.tmpdir(), "pd-first-ui-independent-"),
  );
let context;
const results = [];
try {
  context = await chromium.launchPersistentContext(temporary, {
    headless: true,
    executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  const worker =
      context.serviceWorkers()[0] ||
      (await context.waitForEvent("serviceworker")),
    url =
      "chrome-extension://" +
      new URL(worker.url()).host +
      "/src/options/index.html",
    p = await context.newPage(),
    peer = await context.newPage();
  p.setDefaultTimeout(5000);
  peer.setDefaultTimeout(5000);
  await p.addInitScript(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.firstIO = {
      original,
      mode: null,
      target: "PROMPTS_SAVE",
      writes: [],
      release: null,
      matched: 0,
    };
    chrome.runtime.sendMessage = (message, ...rest) => {
      const io = window.firstIO;
      if (message.type === "PROMPTS_SAVE")
        io.writes.push(JSON.parse(JSON.stringify(message)));
      if (!io.mode || message.type !== io.target)
        return original(message, ...rest);
      const mode = io.mode;
      io.mode = null;
      io.matched++;
      const callback = typeof rest.at(-1) === "function" ? rest.at(-1) : null;
      const deliver = (response) => {
        if (mode !== "hold-lost") {
          callback(response);
          return;
        }
        const descriptor = Object.getOwnPropertyDescriptor(
          chrome.runtime,
          "lastError",
        );
        Object.defineProperty(chrome.runtime, "lastError", {
          configurable: true,
          get: () => ({
            message: "The message port closed before a response was received.",
          }),
        });
        try {
          callback(response);
        } finally {
          if (descriptor)
            Object.defineProperty(chrome.runtime, "lastError", descriptor);
          else delete chrome.runtime.lastError;
        }
      };
      if (callback)
        return original(message, (response) => {
          io.release = () => deliver(response);
        });
      return original(message, ...rest).then(
        (response) =>
          new Promise((resolve, reject) => {
            io.release = () =>
              mode === "hold-lost"
                ? reject(
                    new Error(
                      "The message port closed before a response was received.",
                    ),
                  )
                : resolve(response);
          }),
      );
    };
  });
  await p.goto(url);
  const field = (page, name) => page.getByLabel(name, { exact: true }),
    save = (page) => page.getByRole("button", { name: "Save", exact: true });
  await field(p, "Prompt title").waitFor();
  const request = async (message) =>
      JSON.parse(
        await p.evaluate(
          async (data) =>
            JSON.stringify(await window.firstIO.original(JSON.parse(data))),
          JSON.stringify(message),
        ),
      ),
    seed = (await request({ type: "PROMPTS_LIST" })).data[0],
    stamp = "2026-01-02T00:00:00Z",
    base = {
      ...seed,
      id: "independent-baseline",
      command: "/independent-baseline",
      title: "Existing independent baseline",
      aliases: [],
      tags: [],
      body: "Existing {{subject}}",
      defaultVersionId: "v1",
      versions: [
        {
          ...seed.versions[0],
          id: "v1",
          promptId: "independent-baseline",
          content: "Existing {{subject}}",
          isDefault: true,
          createdAt: stamp,
        },
      ],
      variables: {
        subject: { name: "subject", required: true, defaultValue: "Existing" },
      },
      variants: [],
      usageCount: 0,
      useCount: 0,
      hostUseStats: {},
      createdAt: stamp,
      updatedAt: stamp,
    },
    rows = async () => (await request({ type: "PROMPTS_LIST" })).data,
    select = async (page, record) => {
      await page
        .getByRole("button", {
          name: record.title + " " + record.command,
          exact: true,
        })
        .click();
      await page.waitForFunction(
        (value) =>
          document.querySelector('[aria-label="Prompt title"]').value === value,
        record.title,
      );
    },
    capture = async () => ({
      title: await field(p, "Prompt title").inputValue(),
      body: await field(p, "Prompt content").inputValue(),
      default: await field(p, "Default value for subject").inputValue(),
      variant: await field(p, "Variant name").inputValue(),
      note: await field(p, "Changelog").inputValue(),
      minor: (await field(p, "Minor edit without version").count())
        ? await field(p, "Minor edit without version").isChecked()
        : null,
      command: await field(p, "Command").inputValue(),
    }),
    fill = async (prefix, minor) => {
      await field(p, "Prompt title").fill(prefix + " title");
      await field(p, "Prompt content").fill(prefix + " {{subject}}");
      await field(p, "Default value for subject").fill(prefix + " default");
      await field(p, "Variant name").fill(prefix + " variant");
      await field(p, "Changelog").fill(prefix + " note");
      if (await field(p, "Minor edit without version").count())
        await field(p, "Minor edit without version").setChecked(minor);
    },
    reset = async () => {
      await request({ type: "PROMPTS_REPLACE_ALL", prompts: [base] });
      await p.reload();
      await field(p, "Prompt title").waitFor();
      await select(p, base);
      await p.waitForTimeout(200);
    },
    stage = async (prefix, acceptLeave = false) => {
      const accept = (d) => d.accept();
      if (acceptLeave) p.once("dialog", accept);
      await p.getByRole("button", { name: "New prompt", exact: true }).click();
      if (acceptLeave) p.off("dialog", accept);
      await p.locator("[data-pd-editor-new]").waitFor();
      await field(p, "Prompt content").fill(prefix + " {{subject}}");
      await p.getByRole("button", { name: "Add variant", exact: true }).click();
      await fill(prefix, false);
    },
    arm = async (mode) =>
      p.evaluate(
        (mode) =>
          Object.assign(window.firstIO, {
            mode,
            target: "PROMPTS_SAVE",
            matched: 0,
            release: null,
          }),
        mode,
      ),
    waitHeld = () =>
      p.waitForFunction(() => typeof window.firstIO.release === "function"),
    release = () =>
      p.evaluate(() => {
        const fn = window.firstIO.release;
        window.firstIO.release = null;
        fn();
      }),
    writes = () => p.evaluate(() => window.firstIO.writes);
  const sameForm = (expected, observed) =>
    equal({ ...expected, minor: observed.minor }, observed) &&
    (expected.minor === null
      ? observed.minor === null || observed.minor === false
      : expected.minor === observed.minor);
  // Positively verify both production callback and Promise hold/loss observer shapes on real reads.
  const transport = await p.evaluate(async () => {
    const checks = {};
    for (const mode of ["hold", "hold-lost"])
      for (const callback of [true, false]) {
        Object.assign(window.firstIO, {
          mode,
          target: "PROMPTS_LIST",
          matched: 0,
          release: null,
        });
        let count = 0;
        const pending = callback
          ? new Promise((resolve) =>
              chrome.runtime.sendMessage(
                { type: "PROMPTS_LIST" },
                (response) => {
                  count++;
                  resolve({
                    response,
                    error: chrome.runtime.lastError?.message,
                  });
                },
              ),
            )
          : chrome.runtime.sendMessage({ type: "PROMPTS_LIST" }).then(
              (response) => ({ response }),
              (error) => ({ error: String(error) }),
            );
        await new Promise((resolve, reject) => {
          const end = Date.now() + 4000;
          const poll = () =>
            window.firstIO.release
              ? resolve()
              : Date.now() > end
                ? reject(Error("No held native response"))
                : setTimeout(poll, 10);
          poll();
        });
        const fn = window.firstIO.release;
        window.firstIO.release = null;
        fn();
        const observed = await pending;
        checks[mode + "-" + callback] =
          window.firstIO.matched === 1 &&
          (callback ? count === 1 : true) &&
          (mode === "hold"
            ? observed.response.ok === true && !observed.error
            : Boolean(observed.error));
      }
    window.firstIO.target = "PROMPTS_SAVE";
    return checks;
  });
  if (!Object.values(transport).every(Boolean))
    throw Error("Transport observer control failed");
  if (results.length)
    await fs.writeFile(
      output,
      JSON.stringify(
        {
          sourceRevision: process.env.PROMPTDECK_EVAL_COMMIT,
          incomplete: true,
          results,
        },
        null,
        2,
      ),
    );
  await reset();
  await stage("Submitted");
  const submitted = await capture();
  await arm("hold");
  await save(p).click();
  await waitHeld();
  const initialWrites = await writes(),
    id = initialWrites[0].prompt.id,
    committedBefore = (await rows()).find((x) => x.id === id);
  await p.waitForTimeout(250);
  await fill("Later", true);
  const later = await capture();
  await release();
  await p.waitForTimeout(250);
  const afterAck = await capture(),
    committedAfter = (await rows()).find((x) => x.id === id),
    bodyAfterAck = await p.locator("body").innerText();
  await field(p, "Minor edit without version").uncheck();
  await save(p).click();
  await p.waitForTimeout(250);
  const extended = (await rows()).find((x) => x.id === id),
    afterWrites = await writes();
  results.push({
    name: "available post-submit fields survive native commit invalidation before held acknowledgement",
    passed:
      initialWrites.length === 1 &&
      initialWrites[0].expectedPrompt === null &&
      committedBefore?.versions.length === 1 &&
      committedBefore.versions[0].content === submitted.body &&
      sameForm(later, afterAck) &&
      equal(committedBefore, committedAfter) &&
      /Unsaved changes/.test(bodyAfterAck) &&
      afterWrites.length === 2 &&
      afterWrites[1].expectedPrompt?.id === id &&
      extended?.versions.length === 2 &&
      extended.versions[0].content === submitted.body &&
      extended.versions[1].content === later.body &&
      extended.variables.subject.defaultValue === later.default &&
      extended.variants[0].name === later.variant,
    observed: {
      submitted,
      later,
      afterAck,
      committedBefore,
      committedAfter,
      extended,
      afterWrites,
      bodyAfterAck,
    },
  });
  if (results.length)
    await fs.writeFile(
      output,
      JSON.stringify(
        {
          sourceRevision: process.env.PROMPTDECK_EVAL_COMMIT,
          incomplete: true,
          results,
        },
        null,
        2,
      ),
    );
  await reset();
  await stage("Old first");
  await arm("hold");
  await save(p).click();
  await waitHeld();
  const oldWrite = (await writes())[0],
    oldSaved = (await rows()).find((x) => x.id === oldWrite.prompt.id);
  await stage("Newer stage", true);
  const newDraft = await capture(),
    beforeRelease = await rows();
  await release();
  await p.waitForTimeout(250);
  const afterOldAck = await capture(),
    beforeNewSave = await rows();
  await save(p).click();
  await p.waitForTimeout(250);
  const lateWrites = await writes(),
    newId = lateWrites[1]?.prompt.id,
    newSaved = (await rows()).find((x) => x.id === newId);
  results.push({
    name: "late old acknowledgement cannot clear or retarget newer stage",
    passed:
      oldSaved?.versions.length === 1 &&
      equal(newDraft, afterOldAck) &&
      equal(beforeRelease, beforeNewSave) &&
      beforeNewSave.length === 2 &&
      lateWrites.length === 2 &&
      lateWrites[1].expectedPrompt === null &&
      newId !== oldWrite.prompt.id &&
      newSaved?.versions.length === 1 &&
      newSaved.versions[0].content === newDraft.body &&
      newSaved.title === newDraft.title,
    observed: {
      oldWrite,
      oldSaved,
      newDraft,
      afterOldAck,
      beforeRelease,
      beforeNewSave,
      lateWrites,
      newSaved,
    },
  });
  if (results.length)
    await fs.writeFile(
      output,
      JSON.stringify(
        {
          sourceRevision: process.env.PROMPTDECK_EVAL_COMMIT,
          incomplete: true,
          results,
        },
        null,
        2,
      ),
    );
  await reset();
  await stage("Unknown submitted");
  await arm("hold-lost");
  await save(p).click();
  await waitHeld();
  const uncertainWrite = (await writes())[0],
    unknownId = uncertainWrite.prompt.id;
  await fill("Unknown later", true);
  const unknownDraft = await capture();
  await peer.goto(url);
  const remotelySaved = (await rows()).find((x) => x.id === unknownId);
  await select(peer, remotelySaved);
  await field(peer, "Prompt title").fill("Remote exact identity");
  await field(peer, "Prompt content").fill("Remote latest {{subject}}");
  await save(peer).click();
  await peer.getByText("Saved locally", { exact: true }).first().waitFor();
  await release();
  await p.waitForTimeout(250);
  const unknownBeforeCheck = await capture(),
    unknownText = await p.locator("body").innerText(),
    blockedBefore = await save(p).isDisabled();
  await p
    .getByRole("button", { name: "Check saved library", exact: true })
    .click();
  await p.waitForTimeout(150);
  const checked = await capture(),
    latest = (await rows()).find((x) => x.id === unknownId),
    beforeChoice = await rows(),
    countBeforeChoice = (await writes()).length;
  const accept = (d) => d.accept();
  p.once("dialog", accept);
  await p
    .getByRole("button", {
      name: latest.title + " " + latest.command,
      exact: true,
    })
    .click();
  p.off("dialog", accept);
  await p.waitForTimeout(200);
  const selected = await capture();
  results.push({
    name: "lost reply needs explicit exact-row discard choice without overwrite or automatic adoption",
    passed:
      blockedBefore &&
      /could not be confirmed|unconfirmed/i.test(unknownText) &&
      equal(unknownDraft, unknownBeforeCheck) &&
      equal(unknownDraft, checked) &&
      countBeforeChoice === 1 &&
      (await writes()).length === 1 &&
      equal(beforeChoice, await rows()) &&
      selected.title === latest.title &&
      selected.body ===
        latest.versions.find((x) => x.id === latest.defaultVersionId).content &&
      (await p.locator("[data-pd-editor-new]").count()) === 0,
    observed: {
      uncertainWrite,
      unknownDraft,
      unknownBeforeCheck,
      checked,
      unknownText,
      blockedBefore,
      beforeChoice,
      selected,
      writeCount: (await writes()).length,
    },
  });
  if (results.length)
    await fs.writeFile(
      output,
      JSON.stringify(
        {
          sourceRevision: process.env.PROMPTDECK_EVAL_COMMIT,
          incomplete: true,
          results,
        },
        null,
        2,
      ),
    );
  await reset();
  await stage("Wrong-ID submitted");
  await arm("hold-lost");
  await save(p).click();
  await waitHeld();
  const wrongWrite = (await writes())[0],
    originalId = wrongWrite.prompt.id;
  await fill("Wrong-ID later", true);
  const different = {
    ...base,
    id: "different-saved-owner",
    title: "Different saved owner",
    command: wrongWrite.prompt.command,
    body: "Different owner body",
    versions: [
      {
        ...base.versions[0],
        promptId: "different-saved-owner",
        content: "Different owner body",
      },
    ],
    variables: {},
    variants: [],
  };
  await request({ type: "PROMPTS_REPLACE_ALL", prompts: [base, different] });
  await release();
  await p.waitForTimeout(250);
  const beforeCommandEdit = await capture();
  await field(p, "Command").fill("temporary-free-command");
  const staysBlocked = await save(p).isDisabled();
  await field(p, "Command").fill(wrongWrite.prompt.command.replace(/^\//, ""));
  const beforeWrongCheck = await rows();
  await p
    .getByRole("button", { name: "Check saved library", exact: true })
    .click();
  await p.waitForTimeout(150);
  const afterWrongCheck = await capture(),
    verifiedAbsent = !(await save(p).isDisabled());
  await save(p).click();
  await p.waitForTimeout(200);
  const collisionText = await p.locator("body").innerText(),
    wrongRows = await rows();
  results.push({
    name: "wrong saved ID with same command is not silently adopted or overwritten",
    passed:
      beforeCommandEdit.title === "Wrong-ID later title" &&
      staysBlocked &&
      afterWrongCheck.title === "Wrong-ID later title" &&
      verifiedAbsent &&
      equal(beforeWrongCheck, wrongRows) &&
      !wrongRows.some((x) => x.id === originalId) &&
      (await writes()).length === 2 &&
      (await writes())[1].expectedPrompt === null &&
      /collision|different command|alias/i.test(collisionText) &&
      (await p.locator("[data-pd-editor-new]").count()) === 1,
    observed: {
      wrongWrite,
      beforeCommandEdit,
      staysBlocked,
      afterWrongCheck,
      verifiedAbsent,
      beforeWrongCheck,
      wrongRows,
      collisionText,
      writes: await writes(),
    },
  });
  const sourceRevision = process.env.PROMPTDECK_EVAL_COMMIT,
    source = path.resolve(dist, ".."),
    sourceHashes = {};
  if (!/^[a-f0-9]{40}$/.test(sourceRevision || ""))
    throw Error("Set full PROMPTDECK_EVAL_COMMIT");
  for (const file of [
    "src/options/main.tsx",
    "src/options/PromptEditor.tsx",
    "src/shared/storage/promptRepository.ts",
    "src/shared/runtime/sendMessage.ts",
    "src/background/index.ts",
  ])
    sourceHashes[file] = createHash("sha256")
      .update(await fs.readFile(path.join(source, file)))
      .digest("hex");
  const report = {
    sourceRevision,
    sourceHashes,
    driverSha256: createHash("sha256")
      .update(await fs.readFile(new URL(import.meta.url)))
      .digest("hex"),
    protocolSha256: createHash("sha256")
      .update(
        await fs.readFile(
          new URL("./independent-protocol.json", import.meta.url),
        ),
      )
      .digest("hex"),
    transport,
    browserVersion: context.browser()?.version(),
    evidenceType:
      "Synthetic isolated actual browser creation and peer save, native IDB commits with callback-aware held/lost reply boundaries",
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
} catch (error) {
  await fs.writeFile(
    output,
    JSON.stringify(
      {
        sourceRevision: process.env.PROMPTDECK_EVAL_COMMIT,
        incomplete: true,
        error: String(error),
        results,
      },
      null,
      2,
    ),
  );
  throw error;
} finally {
  await context?.close();
  await fs.rm(temporary, { recursive: true, force: true });
}
