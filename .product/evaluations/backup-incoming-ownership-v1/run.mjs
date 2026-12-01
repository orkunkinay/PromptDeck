import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';

const [cliArgument, revision = 'unspecified'] = process.argv.slice(2);
if (!cliArgument) throw new Error('Usage: node run.mjs <packaged-cli> <revision>');
const cli = resolve(cliArgument);
const directory = mkdtempSync(resolve(tmpdir(), 'pd-incoming-ownership-'));
const fixtures = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url)));
const sentinel = structuredClone(fixtures.find(f => f.name === 'unique-control').backup);
sentinel.data.prompts = [structuredClone(sentinel.data.prompts[0])];
Object.assign(sentinel.data.prompts[0], { id: 'sentinel', title: 'Sentinel', command: '/sentinel' });
sentinel.data.prompts[0].versions[0].promptId = 'sentinel';
const seedFile = resolve(directory, 'sentinel.json');
writeFileSync(seedFile, JSON.stringify(sentinel));

function call(library, args) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8', env: { ...process.env, PROMPTDECK_LIBRARY: library }
  });
  return { args, status: result.status, stdout: result.stdout.trimEnd(), stderr: result.stderr.trimEnd() };
}
const results = [];
for (const fixture of fixtures) {
  const file = resolve(directory, fixture.name + '.json');
  writeFileSync(file, JSON.stringify(fixture.backup));
  for (const mode of ['merge-safe', 'merge-update', 'replace']) {
    const library = resolve(directory, fixture.name + '-' + mode + '.json');
    const seed = call(library, ['import', seedFile, '--mode', 'replace']);
    const before = readFileSync(library, 'utf8');
    const preview = call(library, ['import', file, '--mode', mode, '--dry-run', '--json']);
    const dryRunUnchanged = before === readFileSync(library, 'utf8');
    const apply = call(library, ['import', file, '--mode', mode]);
    const applyUnchanged = before === readFileSync(library, 'utf8');
    const stored = JSON.parse(readFileSync(library, 'utf8')).prompts;
    results.push({ name: fixture.name, mode, seed, preview, dryRunUnchanged, apply,
      applyUnchanged, stored: stored.map(({ id, command, aliases, body }) => ({ id, command, aliases, body })),
      print: call(library, ['print', fixture.token]), printBeta: call(library, ['print', '/beta']) });
  }
}
console.log(JSON.stringify({ evidenceType: 'synthetic', sourceRevision: revision, node: process.version, directory, results }, null, 2));
