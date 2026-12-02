import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!sourceArg || !revision || !output) throw Error('Usage: node stdin-feedback.mjs SOURCE REVISION OUTPUT');
const source = resolve(sourceArg);
const executable = join(source, 'bin/promptdeck.mjs');
const fixture = mkdtempSync(join(tmpdir(), 'pd-backup-feedback-'));
try {
  const emptyPath = join(fixture, 'empty-path');
  const target = join(fixture, 'unused-parent', 'library.json');
  mkdirSync(emptyPath);
  const marker = 'PDPRIVATE';
  const input = `${marker} synthetic text from a malformed document\n`;
  const child = spawnSync(process.execPath, [executable, 'import', '--stdin', '--library', target], {
    cwd: fixture,
    env: { PATH: emptyPath },
    input,
    encoding: 'utf8',
    timeout: 15000,
  });
  if (child.error) throw child.error;
  const checks = {
    nonzero: child.status === 1,
    actionable: /stdin/i.test(child.stderr) && /complete.*backup/i.test(child.stderr),
    noInputSnippet: !child.stderr.includes(marker) && !child.stdout.includes(marker),
    stdoutEmpty: child.stdout === '',
    noInitialization: !existsSync(join(fixture, 'unused-parent')) && readdirSync(fixture).join('\n') === 'empty-path',
  };
  const report = {
    evidenceType: 'synthetic packaged CLI malformed stdin feedback',
    revision,
    bundleSha256: createHash('sha256').update(readFileSync(executable)).digest('hex'),
    node: process.version,
    syntheticInput: input,
    receipt: { status: child.status, stdout: child.stdout, stderr: child.stderr },
    checks,
    passed: Object.values(checks).every(Boolean),
  };
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report));
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
