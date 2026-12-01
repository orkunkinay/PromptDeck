import { chromium } from 'playwright-core';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const [distArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: runtime-guards.mjs DIST FULL_REVISION OUTPUT');
const dist = resolve(distArg), temporary = await mkdtemp(resolve(tmpdir(), 'pd-first-create-guards-'));
let context;
try {
  context = await chromium.launchPersistentContext(temporary, { headless: true, executablePath: chromium.executablePath(), args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage(); await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await page.getByLabel('Prompt title', { exact: true }).waitFor();
  const request = message => page.evaluate(message => chrome.runtime.sendMessage(message), message);
  const seed = (await request({ type: 'PROMPTS_LIST' })).data[0];
  const fixture = (id, command, aliases = []) => ({ ...seed, id, command, aliases, title: 'Guard ' + id, body: 'First real body', variables: {}, variants: [], defaultVersionId: 'v1',
    versions: [{ ...seed.versions[0], id: 'v1', promptId: id, content: 'First real body', isDefault: true }] });
  const owner = fixture('first-guard-owner', '/first-guard-owner');
  const results = [];
  const create = prompt => request({ type: 'PROMPTS_SAVE', prompt, content: prompt.body, changelog: 'First authored version', expectedPrompt: null });
  await request({ type: 'PROMPTS_REPLACE_ALL', prompts: [] });
  const created = await create(owner);
  const first = (await request({ type: 'PROMPTS_LIST' })).data.find(prompt => prompt.id === owner.id);
  results.push({ id: 'absent-first-create', reply: created, saved: first, pass: created.ok === true && first?.versions.length === 1 && first.versions[0].content === owner.body });
  for (const [id, contender] of [
    ['same-id-cannot-overwrite', { ...owner, body: 'Overwrite attempt', versions: [{ ...owner.versions[0], content: 'Overwrite attempt' }] }],
    ['case-command-cannot-steal', fixture('case-command-contender', '/FIRST-GUARD-OWNER')],
    ['case-alias-cannot-steal', fixture('case-alias-contender', '/other-guard-command', ['/FIRST-GUARD-OWNER'])]
  ]) {
    // Seed a real existing owner separately, so the negative guard cannot pass merely because creation is unsupported.
    await request({ type: 'PROMPTS_REPLACE_ALL', prompts: [owner] });
    const before = (await request({ type: 'PROMPTS_LIST' })).data;
    const reply = await create(contender);
    const after = (await request({ type: 'PROMPTS_LIST' })).data;
    results.push({ id, reply, before, after, pass: reply.ok === false && !/Invalid PROMPTS_SAVE/.test(reply.error ?? '') && isDeepStrictEqual(before, after) });
  }
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const report = { revision, evidenceType: 'synthetic-actual-extension-runtime-contract', browser: context.browser()?.version(),
    runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))), manifestSha256: hash(await readFile(resolve(dist, 'manifest.json'))),
    passed: results.filter(result => result.pass).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total }));
} finally { await context?.close(); await rm(temporary, { recursive: true, force: true }); }
