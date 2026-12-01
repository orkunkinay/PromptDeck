import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
const [cliArg, revision] = process.argv.slice(2);
if (!cliArg) throw new Error('Usage: node run.mjs <packaged-cli> <revision>');
const cli = resolve(cliArg), directory = mkdtempSync(resolve(tmpdir(), 'pd-piped-capture-'));
const input = 'Review this change for correctness.\nKeep the author’s intent.\n';
const file = resolve(directory, 'source.txt');
writeFileSync(file, 'FILE CONTENT\n');
const cases = [
  { name: 'implicit-pipe', args: [], input },
  { name: 'explicit-stdin', args: ['--file', '-'], input },
  { name: 'inline-precedence', args: ['--content', 'INLINE'], input },
  { name: 'file-precedence', args: ['--file', file], input },
  { name: 'explicit-empty-inline', args: ['--content', ''], input },
  { name: 'empty-pipe', args: [], input: '' },
  { name: 'explicit-empty-stdin', args: ['--file', '-'], input: '' },
  { name: 'whitespace-pipe', args: [], input: ' \n\t' },
  { name: 'conflicting-sources', args: ['--content', 'INLINE', '--file', '-'], input }
];
const results = [];
for (const scenario of cases) {
  const library = resolve(directory, scenario.name + '.json');
  function call(args, stdin = '') {
    const r = spawnSync(process.execPath, [cli, ...args], {
      input: stdin, encoding: 'utf8', timeout: 5000,
      env: { ...process.env, PROMPTDECK_LIBRARY: library }
    });
    return { args, status: r.status, error: r.error?.message, stdout: r.stdout, stderr: r.stderr };
  }
  const add = call(['add', '/capture', ...scenario.args], scenario.input);
  const show = call(['show', '/capture', '--json']);
  const persisted = JSON.parse(readFileSync(library, 'utf8')).prompts.find(prompt => prompt.command === '/capture');
  results.push({ ...scenario, add, show, storedContent: persisted?.versions?.[0]?.content ?? null });
}
console.log(JSON.stringify({ evidenceType: 'synthetic', revision, node: process.version, directory, input, results }, null, 2));
