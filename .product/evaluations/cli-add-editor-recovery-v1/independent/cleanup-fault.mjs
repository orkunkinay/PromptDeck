import { build } from 'esbuild';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const [sourceArg, revision, output] = process.argv.slice(2);
const source = resolve(sourceArg), directory = await mkdtemp(resolve(tmpdir(), 'pd-add-cleanup-fault-'));
try {
  const bundle = resolve(directory, 'source.mjs');
  await build({ stdin: { contents: 'export { run } from "./src/cli/run.ts";export { PromptLibrary } from "./src/core/index.ts";', resolveDir: source, sourcefile: 'cleanup-adapter.mjs' }, bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'silent' });
  const { run, PromptLibrary } = await import(pathToFileURL(bundle));
  const library = new PromptLibrary({ path: resolve(directory, 'library.json'), seed: false });
  const draft = resolve(directory, 'owned.prompt.md');
  const body = 'PRIVATE-CLEANUP-CONTROL\r\n';
  const text = '---\ncommand: /cleanup-owned\ntitle: Cleanup control\naliases: []\ntags: []\ndescription: Test\n---\n' + body;
  const stdout = [], stderr = [];
  let editorCalls = 0, disposeCalls = 0;
  const status = await run(['add', '/cleanup-owned', '--edit'], {
    stdout: message => stdout.push(message), stderr: message => stderr.push(message),
    copy: () => { throw Error('Clipboard must remain untouched'); }, clipboardAvailable: () => false,
    createLibrary: () => library, readFile: () => { throw Error('Unexpected file input'); }, writeFile: () => { throw Error('Unexpected export'); },
    readStdin: () => { throw Error('Unexpected stdin'); }, stdinIsTTY: () => false, confirm: async () => false,
    editInEditor: async () => { editorCalls++; await writeFile(draft, text, { mode: 0o600 }); return { text, filePath: draft, dispose: () => { disposeCalls++; throw Error('Synthetic postcommit cleanup fault'); } }; }, platform: process.platform
  });
  const saved = library.resolve('/cleanup-owned').prompt;
  const checks = { successfulCommit: status === 0 && saved.body === body && saved.versions.length === 1, oneEditorAndCleanup: editorCalls === 1 && disposeCalls === 1, cleanupWarning: stderr.some(line => line.includes('could not be removed') && line.includes(draft)), addedReceipt: stderr.some(line => line.startsWith('Added /cleanup-owned')), noDraftBodyInFeedback: ![...stdout, ...stderr].some(line => line.includes('PRIVATE-CLEANUP-CONTROL')), residualDraftExact: await readFile(draft, 'utf8') === text };
  const report = { evidenceType: 'supplemental exact shipped CLI run with controlled EditorDraft.dispose fault; no editor process or clipboard', revision, source, status, editorCalls, disposeCalls, stdout, stderr, saved, checks, pass: Object.values(checks).every(Boolean), cliSourceSha256: createHash('sha256').update(await readFile(resolve(source, 'src/cli/run.ts'))).digest('hex') };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ pass: report.pass, checks }));
} finally { await rm(directory, { recursive: true, force: true }); }
