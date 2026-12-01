import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { isDeepStrictEqual as equal } from "node:util";
const { chromium } = await import(
    pathToFileURL(path.resolve("node_modules/playwright-core/index.mjs"))
  ),
  dist = process.argv[2],
  output = process.argv[3],
  temporary = await fs.mkdtemp(
    path.join(os.tmpdir(), "pd-first-storage-independent-"),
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
    page = await context.newPage();
  await page.goto(
    "chrome-extension://" +
      new URL(worker.url()).host +
      "/src/options/index.html",
  );
  await page.getByLabel("Prompt title", { exact: true }).waitFor();
  const request = async (message) =>
      JSON.parse(
        await page.evaluate(
          async (data) =>
            JSON.stringify(await chrome.runtime.sendMessage(JSON.parse(data))),
          JSON.stringify(message),
        ),
      ),
    seed = (await request({ type: "PROMPTS_LIST" })).data[0],
    stamp = "2026-01-02T00:00:00Z",
    fixture = (id, command, aliases = []) => ({
      ...seed,
      id,
      command,
      aliases,
      title: "Independent " + id,
      body: "Submitted Ω\n",
      defaultVersionId: "v1",
      versions: [
        {
          ...seed.versions[0],
          id: "v1",
          promptId: id,
          content: "Submitted Ω\n",
          createdAt: stamp,
          isDefault: true,
        },
      ],
      variables: {},
      variants: [],
      usageCount: 7,
      useCount: 7,
      lastUsedAt: stamp,
      hostUseStats: { "synthetic.invalid": { useCount: 7, lastUsedAt: stamp } },
      createdAt: stamp,
      updatedAt: stamp,
    }),
    owner = fixture("independent-owner", "/owned", ["/OwnerAlias"]),
    sentinel = fixture("independent-sentinel", "/sentinel"),
    rows = async () => (await request({ type: "PROMPTS_LIST" })).data,
    create = (prompt) =>
      request({
        type: "PROMPTS_SAVE",
        prompt,
        expectedPrompt: null,
        content: prompt.body,
        changelog: "First authored body",
      });
  await page.evaluate(() => {
    window.independentSignals = [];
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes["promptdeck.state"])
        window.independentSignals.push(changes["promptdeck.state"].newValue);
    });
  });
  const beforeAction = async () => {
    await page.waitForTimeout(200);
    await page.evaluate(() => (window.independentSignals = []));
  };
  const afterAction = async () => {
    await page.waitForTimeout(150);
    return await page.evaluate(() => window.independentSignals);
  };
  await request({ type: "PROMPTS_REPLACE_ALL", prompts: [owner, sentinel] });
  await beforeAction();
  const positive = fixture("independent-positive", "/positive"),
    positiveReply = await create(positive),
    positiveSaved = (await rows()).find((x) => x.id === positive.id),
    positiveSignals = await afterAction();
  results.push({
    name: "real null create positive control",
    passed:
      positiveReply.ok === true &&
      positiveSaved?.versions.length === 1 &&
      positiveSaved.versions[0].content === positive.body &&
      positiveSignals.length === 1,
    observed: { positiveReply, positiveSaved, positiveSignals },
  });
  for (const [name, contender] of [
    [
      "expect absent rejects existing ID with free command",
      {
        ...owner,
        command: "/free-different-command",
        title: "Overwrite attempt",
        body: "WRONG",
        versions: [{ ...owner.versions[0], content: "WRONG" }],
      },
    ],
    [
      "expect absent rejects mixed-case command without slash",
      fixture("command-contender", "OwNeD"),
    ],
    [
      "expect absent rejects mixed-case alias without slash",
      fixture("alias-contender", "/free-alias-primary", ["oWnErAlIaS"]),
    ],
  ]) {
    await request({ type: "PROMPTS_REPLACE_ALL", prompts: [owner, sentinel] });
    await beforeAction();
    const before = await rows(),
      reply = await create(contender),
      after = await rows(),
      signals = await afterAction();
    results.push({
      name,
      passed:
        reply.ok === false &&
        !/Invalid PROMPTS_SAVE/i.test(reply.error || "") &&
        equal(before, after) &&
        signals.length === 0,
      observed: { before, reply, after, signals },
    });
  }
  await request({ type: "PROMPTS_REPLACE_ALL", prompts: [owner, sentinel] });
  await beforeAction();
  const patch = await worker.evaluate(() => {
    const native = chrome.storage.local.set.bind(chrome.storage.local);
    globalThis.independentSignalRejections = 0;
    let remaining = 1;
    const wrapper = (items, ...rest) => {
      if (remaining && items["promptdeck.state"]?.reason === "prompts") {
        remaining--;
        globalThis.independentSignalRejections++;
        return Promise.reject(
          new Error(
            "Synthetic state notification rejection after native IDB commit",
          ),
        );
      }
      return native(items, ...rest);
    };
    chrome.storage.local.set = wrapper;
    globalThis.restoreIndependentStorage = () => {
      chrome.storage.local.set = native;
    };
    return chrome.storage.local.set === wrapper;
  });
  if (!patch)
    throw Error("Observer could not install state-signal fault boundary");
  const known = fixture("independent-postcommit", "/postcommit"),
    beforeKnown = await rows(),
    knownReply = await create(known),
    afterKnown = await rows(),
    rejections = await worker.evaluate(
      () => globalThis.independentSignalRejections,
    ),
    signalsKnown = await afterAction();
  await worker.evaluate(() => globalThis.restoreIndependentStorage());
  const persisted = afterKnown.find((x) => x.id === known.id),
    confirmed = knownReply.data?.prompt ?? knownReply.data;
  results.push({
    name: "native commit plus injected invalidation rejection remains known saved",
    classification:
      "Injected worker storage-signal failure after actual IndexedDB write; not a spontaneous native error",
    passed:
      knownReply.ok === true &&
      knownReply.data?.refreshNeeded === true &&
      confirmed?.id === known.id &&
      persisted?.versions.length === 1 &&
      persisted.versions[0].content === known.body &&
      rejections === 1 &&
      signalsKnown.length === 0 &&
      equal(
        beforeKnown,
        afterKnown.filter((x) => x.id !== known.id),
      ),
    observed: {
      knownReply,
      persisted,
      rejections,
      signalsKnown,
      beforeKnown,
      afterKnown,
    },
  });
  const edited = { ...persisted, title: "Explicit second save" },
    secondReply = await request({
      type: "PROMPTS_SAVE",
      prompt: edited,
      expectedPrompt: persisted,
      content: "Second body",
      minorEdit: false,
    }),
    final = (await rows()).find((x) => x.id === known.id);
  results.push({
    name: "known committed identity extends via ordinary expected baseline",
    passed:
      secondReply.ok === true &&
      final?.versions.length === 2 &&
      final.versions[0].content === known.body &&
      final.versions[1].content === "Second body" &&
      final.id === known.id,
    observed: { secondReply, final },
  });
  const sourceRevision = process.env.PROMPTDECK_EVAL_COMMIT,
    source = path.resolve(dist, ".."),
    sourceHashes = {};
  if (!/^[a-f0-9]{40}$/.test(sourceRevision || ""))
    throw Error("Set full PROMPTDECK_EVAL_COMMIT");
  for (const file of [
    "src/shared/storage/promptRepository.ts",
    "src/shared/runtime/sendMessage.ts",
    "src/background/index.ts",
    "src/options/main.tsx",
    "src/options/PromptEditor.tsx",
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
    browserVersion: context.browser()?.version(),
    evidenceType:
      "Synthetic actual extension runtime and IndexedDB, with explicit injected postcommit notification boundary",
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
  await context?.close();
  await fs.rm(temporary, { recursive: true, force: true });
}
