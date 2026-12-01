import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const dist = resolve(process.argv[2] ?? "dist");
const output = resolve(process.argv[3] ?? "/tmp/promptdeck-placeholder-metadata.json");
const profile = await mkdtemp(join(tmpdir(), "pd-placeholder-metadata-"));
const timestamp = "2026-01-01T00:00:00.000Z";
const fixture = (id) => ({
  id,
  title: id,
  command: "/" + id,
  aliases: [],
  tags: [],
  description: "",
  body: "Saved {{existing}}",
  defaultVersionId: "v1",
  versions: [{
    id: "v1",
    promptId: id,
    label: "Original",
    content: "Saved {{existing}}",
    changelog: "Fixture",
    createdAt: timestamp,
    createdBy: "local user",
    isDefault: true,
  }],
  variants: [],
  variables: { existing: { name: "existing", required: true, inputKind: "text", defaultValue: "existing fallback" } },
  createdAt: timestamp,
  updatedAt: timestamp,
  usageCount: 0,
});
const newDefinition = (name) => ({
  name,
  required: false,
  inputKind: "select",
  defaultValue: name + " fallback",
  options: ["one", "two"],
  recentValues: ["recent"],
});
const cases = [
  "manager first save retains new default",
  "major save retains submitted definitions",
  "major save retains prior version and selects new default",
  "minor save retains submitted definitions",
  "minor save updates default without adding a version",
  "removed definitions follow effective content",
  "no-content save uses selected default",
  "new repository record retains supplied metadata",
  "object-property names retain supplied metadata",
];
const results = [];
let context;

try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    executablePath: process.env.PROMPTDECK_CHROMIUM ?? chromium.executablePath(),
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  const origin = `chrome-extension://${new URL(worker.url()).host}`;
  const page = await context.newPage();
  page.setDefaultTimeout(5_000);
  await page.goto(origin + "/src/options/index.html");
  const title = page.getByLabel("Prompt title", { exact: true });
  await title.waitFor();
  const runtime = async (message) => {
    const response = JSON.parse(await page.evaluate(async (payload) => JSON.stringify(await chrome.runtime.sendMessage(JSON.parse(payload))), JSON.stringify(message)));
    assert.equal(response.ok, true, response.error);
    return response.data;
  };
  const savedPrompt = async (id) => (await runtime({ type: "PROMPTS_LIST" })).find((prompt) => prompt.id === id);
  const record = (name, passed, observed) => results.push({ name, passed, observed });

  await page.getByRole("button", { name: "New prompt", exact: true }).click();
  await page.getByText("Created locally", { exact: true }).first().waitFor();
  await title.fill("First metadata save");
  await page.getByLabel("Command", { exact: true }).fill("/metadata-manager");
  await page.locator("textarea").first().fill("Review {{subject}}");
  await page.getByPlaceholder("Default value metadata").fill("the saved subject");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByText("Saved locally", { exact: true }).first().waitFor();
  await page.reload();
  await page.getByRole("button", { name: /First metadata save/ }).click();
  const uiObserved = {
    body: await page.locator("textarea").first().inputValue(),
    defaultValue: await page.getByPlaceholder("Default value metadata").inputValue(),
  };
  record(cases[0], uiObserved.body === "Review {{subject}}" && uiObserved.defaultValue === "the saved subject", uiObserved);

  for (const minorEdit of [false, true]) {
    const id = minorEdit ? "metadata-minor" : "metadata-major";
    await runtime({ type: "PROMPTS_SAVE", prompt: fixture(id), minorEdit: true });
    const prior = await savedPrompt(id);
    const content = "Saved {{existing}} with {{new_value}}";
    const submitted = {
      ...prior,
      body: content,
      variables: { ...prior.variables, new_value: newDefinition("new_value") },
    };
    await runtime({ type: "PROMPTS_SAVE", prompt: submitted, content, minorEdit });
    const saved = await savedPrompt(id);
    const definitionsRetained = JSON.stringify(saved.variables) === JSON.stringify(submitted.variables);
    record(cases[minorEdit ? 3 : 1], definitionsRetained, { variables: saved.variables });
    const old = saved.versions.find((version) => version.id === "v1");
    const current = saved.versions.find((version) => version.id === saved.defaultVersionId);
    const versionPassed = minorEdit
      ? saved.versions.length === 1 && saved.defaultVersionId === "v1" && current.content === content
      : saved.versions.length === 2 && saved.defaultVersionId !== "v1" && old.content === prior.versions[0].content && current.content === content;
    record(cases[minorEdit ? 4 : 2], versionPassed, {
      defaultVersionId: saved.defaultVersionId,
      versions: saved.versions,
    });
  }

  let prompt = await savedPrompt("metadata-major");
  const replacement = "Only {{replacement}}";
  await runtime({
    type: "PROMPTS_SAVE",
    prompt: { ...prompt, body: replacement, variables: { ...prompt.variables, replacement: newDefinition("replacement") } },
    content: replacement,
    minorEdit: false,
  });
  prompt = await savedPrompt(prompt.id);
  record(cases[5],
    Object.keys(prompt.variables).join(",") === "replacement" && prompt.variables.replacement.defaultValue === "replacement fallback",
    { variables: prompt.variables });

  prompt = await savedPrompt("metadata-major");
  const noContent = { ...prompt, body: "Stale {{body_only}}", variables: { ...prompt.variables, body_only: newDefinition("body_only"), existing: newDefinition("existing") } };
  await runtime({ type: "PROMPTS_SAVE", prompt: noContent, minorEdit: true });
  const unchanged = await savedPrompt(prompt.id);
  record(cases[6], Object.keys(unchanged.variables).join(",") === "replacement", { variables: unchanged.variables });

  const direct = fixture("metadata-direct-create");
  const directContent = "First {{created}}";
  await runtime({ type: "PROMPTS_SAVE", prompt: { ...direct, variables: { created: newDefinition("created") } }, content: directContent, minorEdit: true });
  const directSaved = await savedPrompt(direct.id);
  record(cases[7], directSaved.variables.created?.defaultValue === "created fallback", { variables: directSaved.variables });

  const names = ["constructor", "toString", "__proto__"];
  const definitions = Object.fromEntries(names.map((name) => [name, newDefinition(name)]));
  const objectPrompt = fixture("metadata-object-names");
  await runtime({ type: "PROMPTS_SAVE", prompt: objectPrompt, minorEdit: true });
  const objectContent = names.map((name) => "{{" + name + "}}").join(" ");
  await runtime({ type: "PROMPTS_SAVE", prompt: { ...objectPrompt, variables: definitions }, content: objectContent });
  const objectSaved = await savedPrompt(objectPrompt.id);
  record(cases[8], JSON.stringify(objectSaved.variables) === JSON.stringify(definitions), { variables: objectSaved.variables });

  const report = {
    kind: "placeholder-metadata-v1",
    evidenceType: "synthetic",
    dist,
    sourceRevision: process.env.PROMPTDECK_EVAL_COMMIT ?? null,
    repositorySourceSha256: createHash("sha256")
      .update(await readFile(resolve(dist, "../src/shared/storage/promptRepository.ts")))
      .digest("hex"),
    browser: await page.evaluate(() => navigator.userAgent),
    scenariosSha256: createHash("sha256").update(JSON.stringify(cases)).digest("hex"),
    passed: results.filter((result) => result.passed).length,
    total: results.length,
    results,
  };
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ output, passed: report.passed, total: report.total }, null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
