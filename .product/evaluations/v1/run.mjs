import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir, platform, arch } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { createHash } from "node:crypto";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(process.argv[2] || join(here, "../../.."));
const output = resolve(process.argv[3] || join(here, "latest.json"));
const scenarios = JSON.parse(
  await readFile(join(here, "scenarios.json"), "utf8"),
);
const temporary = await mkdtemp(join(tmpdir(), "promptdeck-product-eval-"));
const results = {
  version: 1,
  evidenceType: "synthetic",
  measuredAt: new Date().toISOString(),
  sourceCommit:
    process.env.PROMPTDECK_EVAL_COMMIT ||
    execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: source,
      encoding: "utf8",
    }).trim(),
  sourceProvenance: process.env.PROMPTDECK_EVAL_COMMIT
    ? "tracked-archive"
    : "working-tree",
  sourceHasTrackedChanges: process.env.PROMPTDECK_EVAL_COMMIT
    ? false
    : spawnSync("git", ["diff", "--quiet", "HEAD"], { cwd: source }).status !==
      0,
  environment: { node: process.version, platform: platform(), arch: arch() },
  search: [],
  performance: [],
  cli: [],
  browser: [],
  gaps: [
    "Real-user completion time, discoverability, cognitive load, retention and satisfaction require human studies.",
    "VS Code live extension host, screen readers, external websites and browser popup are unmeasured.",
    "CPU and heap measurements cover the Node search process. They exclude browser total resource consumption.",
  ],
};
results.sourceHashes = {};
for (const file of [
  "src/shared/search/fuzzySearch.ts",
  "src/cli/index.ts",
  "src/cli/run.ts",
  "src/options/Sidebar.tsx",
])
  results.sourceHashes[file] = createHash("sha256")
    .update(await readFile(join(source, file)))
    .digest("hex");
results.scenariosSha256 = createHash("sha256")
  .update(await readFile(join(here, "scenarios.json")))
  .digest("hex");
const date = "2026-01-01T00:00:00.000Z";
function prompt(id, title, extra = {}) {
  return {
    id,
    title,
    command: `/${id}`,
    aliases: [],
    tags: [],
    description: "",
    defaultVersionId: "v1",
    versions: [
      {
        id: "v1",
        promptId: id,
        label: "Original",
        content: `Synthetic content ${id}`,
        changelog: "Fixture",
        createdAt: date,
        createdBy: "local user",
      },
    ],
    variants: [],
    variables: {},
    createdAt: date,
    updatedAt: date,
    usageCount: 0,
    ...extra,
  };
}
function library(size) {
  const fixtures = [
    prompt("review", "Review code", {
      aliases: ["/inspect"],
      tags: ["engineering"],
    }),
    prompt("paper", "Read a paper", {
      tags: ["literature"],
      versions: [
        {
          id: "v1",
          promptId: "paper",
          label: "Original",
          content: "Find counterarguments and limitations.",
          changelog: "Fixture",
          createdAt: date,
          createdBy: "local user",
        },
      ],
    }),
    prompt("notes", "Action items", {
      description: "Turn meeting notes into decisions.",
    }),
    prompt("popular", "Unrelated favourite", {
      favorite: true,
      useCount: 20,
      hostUseStats: { "example.test": { useCount: 10 } },
    }),
    prompt("review-duplicate", "Review code duplicate", {
      versions: [
        {
          id: "v1",
          promptId: "review-duplicate",
          label: "Original",
          content: "Synthetic content review",
          changelog: "Fixture",
          createdAt: date,
          createdBy: "local user",
        },
      ],
    }),
  ];
  return [
    ...fixtures,
    ...Array.from({ length: size - fixtures.length }, (_, i) =>
      prompt(
        `synthetic-${i}`,
        `Synthetic prompt ${String(i).padStart(5, "0")}`,
        {
          tags: [`group-${i % 10}`],
          description: "Reusable synthetic workflow fixture.",
        },
      ),
    ),
  ];
}
const settings = {
  schemaVersion: 1,
  theme: "light",
  trigger: ";;",
  insertionMode: "prefer-direct",
  disabledHosts: [],
  favoritePromptIdsByHost: {},
  rememberVariableValues: false,
  telemetryEnabled: false,
};
async function task(collection, id, run) {
  const start = performance.now();
  try {
    collection.push({
      id,
      passed: true,
      ...(await run()),
      elapsedMs: +(performance.now() - start).toFixed(2),
    });
  } catch (error) {
    collection.push({
      id,
      passed: false,
      error: error.message,
      elapsedMs: +(performance.now() - start).toFixed(2),
    });
  }
}
let context;
let server;
try {
  const searchPath = join(temporary, "search.mjs");
  await build({
    entryPoints: [join(source, "src/shared/search/fuzzySearch.ts")],
    outfile: searchPath,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  const { searchPrompts } = await import(pathToFileURL(searchPath).href);
  for (const scenario of scenarios.searchCases) {
    const found = searchPrompts(library(100), scenario.query, "example.test");
    const rank = scenario.expectedFirst
      ? found.findIndex((item) => item.prompt.id === scenario.expectedFirst) + 1
      : null;
    results.search.push({
      ...scenario,
      passed:
        (scenario.expectedCount === undefined ||
          found.length === scenario.expectedCount) &&
        (scenario.expectedFirst === undefined || rank === 1),
      rank: rank || null,
      count: found.length,
      topFive: found.slice(0, 5).map((item) => item.prompt.id),
    });
  }
  for (const size of scenarios.sizes) {
    const data = library(size);
    for (let i = 0; i < 5; i++) searchPrompts(data, "review");
    const cpuStart = process.cpuUsage();
    const heapBefore = process.memoryUsage().heapUsed;
    const samples = [];
    for (let i = 0; i < scenarios.performanceRepeats; i++) {
      const start = performance.now();
      searchPrompts(
        data,
        scenarios.searchCases[i % scenarios.searchCases.length].query,
      );
      samples.push(performance.now() - start);
    }
    samples.sort((a, b) => a - b);
    results.performance.push({
      size,
      repeats: samples.length,
      medianMs: +samples[Math.floor(samples.length / 2)].toFixed(3),
      p95Ms: +samples[Math.floor(samples.length * 0.95)].toFixed(3),
      cpuMicroseconds: process.cpuUsage(cpuStart),
      heapDeltaBytes: process.memoryUsage().heapUsed - heapBefore,
    });
  }
  const cli = join(temporary, "cli.mjs");
  await build({
    entryPoints: [join(source, "src/cli/index.ts")],
    outfile: cli,
    bundle: true,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  const cliLibrary = join(temporary, "library.json");
  await writeFile(
    cliLibrary,
    JSON.stringify({
      kind: "promptdeck.library",
      schemaVersion: 1,
      updatedAt: date,
      settings,
      prompts: [],
    }),
  );
  function invoke(args, path = cliLibrary) {
    const result = spawnSync(
      process.execPath,
      [cli, ...args, "--library", path],
      { encoding: "utf8", timeout: 15000 },
    );
    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
    };
  }
  await task(results.cli, "cli-create-print", async () => {
    const added = invoke([
      "add",
      "/rsi-check",
      "--title",
      "RSI check",
      "--content",
      "Review {{topic}}.",
    ]);
    const printed = invoke(["print", "/rsi-check", "--var", "topic=design"]);
    if (added.status !== 0 || printed.stdout.trim() !== "Review design.")
      throw new Error(JSON.stringify({ added, printed }));
    return { commands: 2, output: printed.stdout.trim() };
  });
  await task(results.cli, "cli-export-import", async () => {
    const backup = join(temporary, "backup.json");
    const exported = invoke(["export", backup]);
    const importedLibrary = join(temporary, "restored.json");
    const imported = invoke(["import", backup, "--yes"], importedLibrary);
    const printed = invoke(
      ["print", "/rsi-check", "--var", "topic=design"],
      importedLibrary,
    );
    if (
      exported.status !== 0 ||
      imported.status !== 0 ||
      printed.stdout.trim() !== "Review design."
    )
      throw new Error(JSON.stringify({ exported, imported, printed }));
    return { commands: 3, output: printed.stdout.trim() };
  });
  await task(results.cli, "cli-missing-token", async () => {
    const missing = invoke(["print", "/missing-rsi"]);
    if (missing.status === 0 || !missing.stderr)
      throw new Error(JSON.stringify(missing));
    return {
      exitStatus: missing.status,
      hasErrorMessage: Boolean(missing.stderr),
    };
  });
  await task(results.cli, "cli-boosted-zero-match", async () => {
    const boostedLibrary = join(temporary, "boosted-library.json");
    await writeFile(
      boostedLibrary,
      JSON.stringify({
        kind: "promptdeck.library",
        schemaVersion: 1,
        updatedAt: date,
        settings,
        prompts: library(100),
      }),
    );
    const found = invoke(["search", "zzzxxyyqq", "--json"], boostedLibrary);
    const data = JSON.parse(found.stdout);
    return {
      passed: found.status === 0 && data.length === 0,
      exitStatus: found.status,
      expectedCount: 0,
      actualCount: data.length,
      commands: 1,
    };
  });
  // Build in the supplied source directory. Use an isolated tracked checkout for baseline runs.
  for (const args of [
    ["build"],
    ["build", "--config", "vite.content.config.ts"],
  ])
    execFileSync(
      process.execPath,
      [join(source, "node_modules/vite/bin/vite.js"), ...args],
      { cwd: source, stdio: "pipe" },
    );
  const extension = join(source, "dist");
  context = await chromium.launchPersistentContext(join(temporary, "profile"), {
    channel: "chromium",
    headless: true,
    viewport: { width: 1280, height: 900 },
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  let worker = context.serviceWorkers()[0];
  if (!worker) worker = await context.waitForEvent("serviceworker");
  const extensionId = new URL(worker.url()).host;
  const html = await readFile(
    join(source, "tests/e2e/fixtures/prompt-field.html"),
  );
  server = createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.end(html);
  });
  await new Promise((resolveListen) =>
    server.listen(0, "127.0.0.1", resolveListen),
  );
  const field = await context.newPage();
  await field.goto(`http://127.0.0.1:${server.address().port}`);
  for (const [id, selector, query, expected] of [
    [
      "textarea-insertion",
      "#prompt-input",
      ";;blog",
      "Use these notes to evolve a blog post",
    ],
    [
      "rich-editor-insertion",
      "#rich-editor",
      ";;coding",
      "Act as a senior engineer",
    ],
  ]) {
    await task(results.browser, id, async () => {
      await field.locator(selector).click();
      await field.keyboard.type(query);
      await field
        .locator("#promptdeck-root .pd-title")
        .waitFor({ state: "visible", timeout: 5000 });
      await field.keyboard.press("Enter");
      await field.waitForFunction(
        ({ selector, expected }) => {
          const el = document.querySelector(selector);
          return (el.value ?? el.textContent).includes(expected);
        },
        { selector, expected },
        { timeout: 5000 },
      );
      return { clicks: 1, keystrokes: query.length + 1 };
    });
  }
  const manager = await context.newPage();
  await manager.goto(
    `chrome-extension://${extensionId}/src/options/index.html`,
  );
  await manager.getByRole("textbox", { name: "Search prompts" }).waitFor();
  async function seedManager(data) {
    await manager.evaluate(async (prompts) => {
      await new Promise((resolveWrite, reject) => {
        const request = indexedDB.open("PromptDeckDB");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("prompts", "readwrite");
          const store = tx.objectStore("prompts");
          store.clear();
          prompts.forEach((prompt) =>
            store.put({
              ...prompt,
              commandTokens: [prompt.command, ...prompt.aliases],
            }),
          );
          tx.oncomplete = () => {
            db.close();
            resolveWrite();
          };
          tx.onerror = () => reject(tx.error);
        };
      });
    }, data);
    await manager.reload();
    await manager.getByRole("textbox", { name: "Search prompts" }).waitFor();
  }
  await seedManager(library(100));
  await task(results.browser, "manager-zero-match", async () => {
    await manager
      .getByRole("textbox", { name: "Search prompts" })
      .fill("zzzxxyyqq");
    await manager.waitForTimeout(150);
    const count = await manager.locator(".pd-sidebar-prompts button").count();
    return {
      passed: count === 0,
      expectedCount: 0,
      actualCount: count,
      inputActions: 1,
    };
  });
  for (const size of scenarios.sizes)
    await task(results.browser, `manager-size-search-${size}`, async () => {
      await seedManager(library(size));
      const start = performance.now();
      await manager
        .getByRole("textbox", { name: "Search prompts" })
        .fill("/review");
      await manager.locator(".pd-sidebar-prompts button").first().waitFor();
      await manager.waitForFunction(() =>
        document
          .querySelector(".pd-sidebar-prompts button")
          ?.textContent?.includes("Review code"),
      );
      return {
        size,
        searchToFirstResultMs: +(performance.now() - start).toFixed(2),
        renderedResults: await manager
          .locator(".pd-sidebar-prompts button")
          .count(),
        firstResult: await manager
          .locator(".pd-sidebar-prompts button")
          .first()
          .innerText(),
      };
    });
} catch (error) {
  results.fatalError = error.message;
  process.exitCode = 1;
} finally {
  if (context) await context.close();
  if (server) await new Promise((resolveClose) => server.close(resolveClose));
  await rm(temporary, { recursive: true, force: true });
  results.summary = {
    searchPassed: results.search.filter((r) => r.passed).length,
    searchTotal: results.search.length,
    cliPassed: results.cli.filter((r) => r.passed).length,
    cliTotal: results.cli.length,
    browserPassed: results.browser.filter((r) => r.passed).length,
    browserTotal: results.browser.length,
  };
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify({ output, summary: results.summary }));
}
