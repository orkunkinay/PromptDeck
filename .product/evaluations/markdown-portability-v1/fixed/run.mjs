import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const require = createRequire(import.meta.url);
const yaml = require('yaml');
const yamlEntry = require.resolve('yaml');
const yamlPackagePath = resolve(dirname(yamlEntry), 'package.json');
const yamlPackage = JSON.parse(await readFile(yamlPackagePath));
const [sourceArg, revision, output, expectedOptionsSha256] = process.argv.slice(2);
if (!output || !expectedOptionsSha256) throw Error('Usage: run.mjs SOURCE FULL_REVISION OUTPUT EXPECTED_OPTIONS_SHA256');
const source = resolve(sourceArg);
const here = dirname(fileURLToPath(import.meta.url));
const ordinaryReference = await readFile(resolve(here, 'ordinary-reference.md'));
const ordinaryReferenceText = ordinaryReference.toString('utf8');
const referenceId = ordinaryReferenceText.match(/^id: (.+)$/m)?.[1];
if (!referenceId) throw Error('Frozen ordinary reference ID missing');
const artifactDirectory = resolve(output + '.artifacts');
await mkdir(artifactDirectory, { recursive: true });
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-markdown-fixed-'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fixtures = [
  {
    id: 'empty-lists', title: 'Empty Markdown metadata', command: '/markdown-empty',
    aliases: [], tags: [], body: 'LOCAL_MD_EMPTY_BODY\nKeep this line exact.\n'
  },
  {
    id: 'ordinary-lists', title: 'Ordinary Markdown metadata', command: '/markdown-ordinary',
    aliases: ['/md-short'], tags: ['review', 'local'],
    body: 'LOCAL_MD_ORDINARY_BODY\nKeep this line exact.\n'
  },
  {
    id: 'yaml-looking-tags', title: 'Structured-looking tags', command: '/markdown-structured',
    aliases: ['/md-edge'], tags: ['review: source', 'phase #1', 'true', 'false', 'null', '001'],
    body: 'LOCAL_MD_STRUCTURED_BODY\n---\nKeep this body delimiter intact.\n'
  }
];
const parseYaml = text => {
  const document = yaml.parseDocument(text, { schema: 'core', version: '1.2', maxAliasCount: 0, merge: false, uniqueKeys: true });
  const errors = document.errors.map(error => ({ name: error.name, message: error.message }));
  const warnings = document.warnings.map(warning => ({ name: warning.name, message: warning.message }));
  let value;
  if (!errors.length) {
    try { value = document.toJSON(); }
    catch (error) { errors.push({ name: error.name, message: error.message }); }
  }
  return { errors, warnings, value };
};
const parserControls = [
  { id: 'valid-empty-arrays', yaml: 'id: control\ncommand: /control\naliases: []\ntags: []\ndefaultVersionId: v1\n',
    expected: { id: 'control', command: '/control', aliases: [], tags: [], defaultVersionId: 'v1' } },
  { id: 'valid-quoted-tag-strings', yaml: 'id: control\ncommand: /control\naliases: ["/control-alias"]\ntags: ["review: source", "phase #1", "true", "false", "null", "001"]\ndefaultVersionId: v1\n',
    expected: { id: 'control', command: '/control', aliases: ['/control-alias'], tags: fixtures[2].tags, defaultVersionId: 'v1' } }
].map(control => {
  const parsed = parseYaml(control.yaml);
  return { ...control, parsed, pass: parsed.errors.length === 0 && isDeepStrictEqual(parsed.value, control.expected) };
});
if (!parserControls.every(control => control.pass)) throw Error('Independent YAML positive controls failed');
const report = {
  source, revision, evidenceType: 'synthetic actual headless selected Markdown download with independent safe YAML parsing',
  node: process.version, fixtures,
  fixedReference: { file: 'ordinary-reference.md', sha256: hash(ordinaryReference), originalId: referenceId, substitution: 'Only generated selected id on the id: line changes; all other bytes stay exact.' },
  runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))),
  parser: {
    package: 'yaml', version: yamlPackage.version, entryPath: yamlEntry,
    entrySha256: hash(await readFile(yamlEntry)), packageSha256: hash(await readFile(yamlPackagePath)),
    options: { schema: 'core', version: '1.2', maxAliasCount: 0, merge: false, uniqueKeys: true },
    controls: parserControls,
    setupNote: 'Package exports prevented require("yaml/package.json") before browser launch; version was read from the resolved installed package directory. No dependency was added.'
  },
  sourceMarkdownSha256: hash(await readFile(resolve(source, 'src/shared/importExport/markdown.ts'))),
  results: [], pageErrors: []
};
const html = await readFile(resolve(source, 'dist/src/options/index.html'), 'utf8');
const asset = html.match(/src="([^"]+\.js)"/)?.[1].replace(/^\//, '');
report.optionsPath = asset;
report.optionsSha256 = hash(await readFile(resolve(source, 'dist', asset)));
let context;
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
try {
  if (report.optionsSha256 !== expectedOptionsSha256) throw Error('Expected options digest does not match selected archive before browser launch');
  report.expectedOptionsSha256 = expectedOptionsSha256;
  context = await chromium.launchPersistentContext(resolve(temporary, 'profile'), {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: ['--disable-extensions-except=' + resolve(source, 'dist'), '--load-extension=' + resolve(source, 'dist')]
  });
  report.browser = context.browser()?.version();
  await context.addInitScript(() => {
    window.markdownClipboardAttempts = [];
    const denied = async name => { window.markdownClipboardAttempts.push(name); throw Error('Owned Markdown discovery blocks clipboard'); };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: {
        read: async () => denied('read'), readText: async () => denied('readText'),
        write: async () => denied('write'), writeText: async () => denied('writeText')
      }
    });
    const original = document.execCommand?.bind(document);
    document.execCommand = (name, ...args) => {
      if (/copy|cut|paste/i.test(String(name))) { window.markdownClipboardAttempts.push('execCommand:' + name); return false; }
      return original?.(name, ...args) ?? false;
    };
    for (const name of ['copy', 'cut', 'paste']) document.addEventListener(name, event => {
      window.markdownClipboardAttempts.push('DOM:' + name);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    window.markdownClipboardGuard = true;
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const manager = await context.newPage();
  manager.setDefaultTimeout(5000);
  manager.on('pageerror', error => report.pageErrors.push(String(error)));
  await manager.goto('chrome-extension://' + new URL(worker.url()).host + '/src/options/index.html');
  const title = manager.getByLabel('Prompt title', { exact: true });
  const command = manager.getByLabel('Command', { exact: true });
  const body = manager.getByLabel('Prompt content', { exact: true });
  await title.waitFor();
  const send = async message => {
    const response = await manager.evaluate(message => chrome.runtime.sendMessage(message), message);
    if (!response?.ok) throw Error('Actual runtime failed: ' + JSON.stringify(response));
    return response.data;
  };
  const list = () => send({ type: 'PROMPTS_LIST' });
  for (const fixture of fixtures) {
    await manager.getByRole('button', { name: 'New prompt', exact: true }).click();
    await manager.locator('[data-pd-editor-new]').waitFor();
    await title.fill(fixture.title);
    await command.fill(fixture.command.slice(1));
    await manager.getByLabel('Aliases', { exact: true }).fill(fixture.aliases.join(', '));
    await manager.getByLabel('Tags', { exact: true }).fill(fixture.tags.join(', '));
    await body.fill(fixture.body);
    await manager.getByRole('button', { name: 'Save', exact: true }).click();
    await manager.waitForFunction(async command => {
      const response = await chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' });
      return response?.ok && response.data.some(prompt => prompt.command === command);
    }, fixture.command);
    await pause(100);
    const before = await list();
    const saved = before.find(prompt => prompt.command === fixture.command);
    const settingsBefore = await send({ type: 'SETTINGS_GET' });
    const exportButton = manager.getByRole('button', { name: 'Export selected Markdown', exact: true });
    await exportButton.scrollIntoViewIfNeeded();
    const action = { text: await exportButton.innerText(), accessibility: await exportButton.ariaSnapshot(), visible: await exportButton.isVisible() };
    const pending = manager.waitForEvent('download');
    await exportButton.click();
    const download = await pending;
    const file = resolve(artifactDirectory, fixture.id + '.md');
    await download.saveAs(file);
    const bytes = await readFile(file);
    const text = bytes.toString('utf8');
    if (!text.startsWith('---\n')) throw Error('Downloaded file lacks frontmatter delimiter');
    const boundary = text.indexOf('\n---\n', 4);
    if (boundary < 0) throw Error('Downloaded file lacks closing frontmatter delimiter');
    const frontmatter = text.slice(4, boundary);
    const remainder = text.slice(boundary + '\n---\n'.length);
    const heading = '\n# ' + fixture.title + '\n\n';
    const extractedBody = remainder.startsWith(heading) ? remainder.slice(heading.length) : null;
    const parsed = parseYaml(frontmatter);
    const after = await list();
    const settingsAfter = await send({ type: 'SETTINGS_GET' });
    const otherPrompts = before.filter(prompt => prompt.id !== saved.id);
    const clipboard = await manager.evaluate(() => ({
      installed: window.markdownClipboardGuard, attempts: structuredClone(window.markdownClipboardAttempts)
    }));
    const checks = {
      actualAuthoredMetadata: saved.command === fixture.command && saved.title === fixture.title &&
        isDeepStrictEqual(saved.aliases, fixture.aliases) && isDeepStrictEqual(saved.tags, fixture.tags),
      parserAcceptedFrontmatter: parsed.errors.length === 0,
      idExact: parsed.value?.id === saved.id,
      commandExact: parsed.value?.command === fixture.command,
      aliasArrayExact: isDeepStrictEqual(parsed.value?.aliases, fixture.aliases),
      tagArrayExact: isDeepStrictEqual(parsed.value?.tags, fixture.tags),
      defaultVersionExact: parsed.value?.defaultVersionId === saved.defaultVersionId,
      titleExact: remainder.startsWith(heading),
      bodyExact: extractedBody === fixture.body,
      filenameExact: download.suggestedFilename() === saved.id + '.md',
      noOtherPromptIdentifiers: otherPrompts.every(prompt => !text.includes(prompt.id) && !text.includes(prompt.command)),
      noOtherPromptBodies: otherPrompts.every(prompt => !prompt.versions.some(version => version.content && text.includes(version.content))),
      noSettingsFields: !['settings:', 'disabledHosts:', 'favoritePromptIdsByHost:', 'telemetryEnabled:', 'rememberVariableValues:'].some(field => frontmatter.includes(field)),
      exportReadOnly: isDeepStrictEqual(before, after) && isDeepStrictEqual(settingsBefore, settingsAfter),
      zeroClipboard: clipboard.installed && clipboard.attempts.length === 0
    };
    let ordinaryReferenceExpected;
    if (fixture.id === 'ordinary-lists') {
      ordinaryReferenceExpected = ordinaryReferenceText.replace('id: ' + referenceId + '\n', 'id: ' + saved.id + '\n');
      checks.ordinaryByteCompatibility = bytes.equals(Buffer.from(ordinaryReferenceExpected));
    }
    const result = {
      ...(ordinaryReferenceExpected ? { ordinaryReferenceExpected, ordinaryReferenceExpectedSha256: hash(Buffer.from(ordinaryReferenceExpected)) } : {}),
      id: fixture.id, fixture, saved, action,
      download: { filename: download.suggestedFilename(), bytes: bytes.length, sha256: hash(bytes), fileError: await download.failure(), text },
      frontmatter, parsed, heading, extractedBody,
      before, after, settingsBefore, settingsAfter, clipboard, checks, pass: Object.values(checks).every(Boolean)
    };
    report.results.push(result);
    await writeFile(output, JSON.stringify({ ...report, incomplete: true }, null, 2) + '\n');
  }
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
  report.profileRemoved = await access(temporary).then(() => false, () => true);
  report.browserClosed = true;
}
report.passed = report.results.filter(result => result.pass).length;
report.total = fixtures.length;
report.assertionsPassed = report.results.flatMap(result => Object.values(result.checks)).filter(Boolean).length;
report.assertionsTotal = report.results.flatMap(result => Object.values(result.checks)).length;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  error: report.error, passed: report.passed, total: report.total, assertionsPassed: report.assertionsPassed, assertionsTotal: report.assertionsTotal,
  results: report.results.map(({ id, parsed, checks, download }) => ({
    id, parsed, checks, filename: download.filename, bytes: download.bytes
  })), pageErrors: report.pageErrors, profileRemoved: report.profileRemoved, browserClosed: report.browserClosed
}, null, 2));
