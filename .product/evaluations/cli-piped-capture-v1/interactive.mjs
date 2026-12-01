import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
const [sourceArg, revision] = process.argv.slice(2);
const source = resolve(sourceArg);
const { run } = await import(pathToFileURL(resolve(source, 'src/cli/run.ts')).href);
const { PromptLibrary } = await import(pathToFileURL(resolve(source, 'src/core/library.ts')).href);
const directory = mkdtempSync(resolve(tmpdir(), 'pd-capture-interactive-'));
const cases = [
  { name: 'tty-no-source', tty: true, args: [], editor: 'unchanged' },
  { name: 'tty-editor-save', tty: true, args: ['--edit'], editor: 'save' },
  { name: 'pipe-editor-save', tty: false, args: ['--edit'], editor: 'save' },
  { name: 'tty-editor-cancel', tty: true, args: ['--edit'], editor: 'cancel' }
];
const results = [];
for (const scenario of cases) {
  const libraryPath = resolve(directory, scenario.name + '.json');
  let reads = 0, editorCalls = 0;
  const stdout = [], stderr = [];
  const io = {
    stdout: text => stdout.push(text), stderr: text => stderr.push(text),
    copy: () => { throw new Error('Unexpected clipboard access'); }, clipboardAvailable: () => false,
    createLibrary: path => new PromptLibrary({ path: path || libraryPath }),
    readFile: path => readFileSync(path, 'utf8'), writeFile: (path, text) => writeFileSync(path, text),
    readStdin: () => { reads++; throw new Error('Unexpected stdin read; would consume or block'); },
    stdinIsTTY: () => scenario.tty, confirm: () => true, platform: 'linux',
    editInEditor: async initial => {
      editorCalls++;
      if (scenario.editor === 'cancel') return undefined;
      return scenario.editor === 'save' ? initial + '\nEDITOR BODY\n' : initial;
    }
  };
  const status = await run(['add', '/capture', ...scenario.args], io);
  const storedContent = io.createLibrary().list().find(prompt => prompt.command === '/capture')?.versions[0]?.content ?? null;
  results.push({ ...scenario, status, reads, editorCalls, stdout, stderr, storedContent });
}
console.log(JSON.stringify({ evidenceType: 'synthetic-cli-io-not-native-terminal', revision, results }, null, 2));
