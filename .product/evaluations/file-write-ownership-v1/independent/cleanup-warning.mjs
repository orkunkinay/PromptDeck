import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const [sourceArg, revision, output] = process.argv.slice(2);
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const temporary = mkdtempSync('/tmp/pd040-warning-');
const library = resolve(temporary, 'library.json');
const bundle = resolve(source, 'bin/promptdeck.mjs');
const preloader = resolve(here, 'cleanup-warning-preload.cjs');
const cli = (args, inject = false) => {
  const run = spawnSync(process.execPath, [...(inject ? ['--require', preloader] : []), bundle, ...args, '--library', library], {
    env: { ...process.env, PROMPTDECK_LIBRARY: library, PD040_CLEANUP_LIBRARY: library }, encoding: 'utf8', timeout: 10000
  });
  return { status: run.status, signal: run.signal, stdout: run.stdout, stderr: run.stderr, error: run.error?.message };
};
let report;
try {
  const seed = cli(['add', '/cleanup-base', '--content', 'BASE']);
  const injected = cli(['add', '/cleanup-saved', '--content', 'ACKNOWLEDGED'], true);
  const afterCommit = JSON.parse(readFileSync(library, 'utf8'));
  const namespace = resolve(temporary, '.library.json.promptdeck-writers');
  const markersAfterCommit = readdirSync(namespace);
  const recovery = cli(['add', '/cleanup-followup', '--content', 'AFTER']);
  const final = JSON.parse(readFileSync(library, 'utf8'));
  const markersAfterRecovery = readdirSync(namespace);
  const checks = {
    initialized: seed.status === 0,
    acknowledgedOnce: injected.status === 0 && injected.stderr.includes('Added /cleanup-saved'),
    exactCommittedRecord: afterCommit.prompts.find(prompt => prompt.command === '/cleanup-saved')?.body === 'ACKNOWLEDGED',
    authoritativeWarning: /PROMPTDECK_LIBRARY_COMMITTED_CLEANUP/.test(injected.stderr) && /write committed.*Review the saved library before retrying/s.test(injected.stderr),
    exactDeadMarkerRemains: markersAfterCommit.length === 1 && markersAfterCommit[0].startsWith('v1-'),
    laterOperationRecovers: recovery.status === 0 && final.prompts.some(prompt => prompt.command === '/cleanup-followup') && final.prompts.some(prompt => prompt.command === '/cleanup-saved'),
    markerCleaned: markersAfterRecovery.length === 0
  };
  report = { evidenceType: 'synthetic actual CLI post-commit cleanup failure', revision, seed, injected, afterCommit, markersAfterCommit, recovery, final, markersAfterRecovery,
    checks, passed: Object.values(checks).filter(Boolean).length, total: Object.keys(checks).length };
} finally {
  rmSync(temporary, { recursive: true, force: true });
  if (report) {
    report.scripts = Object.fromEntries(['cleanup-warning.mjs','cleanup-warning-preload.cjs'].map(name => [name,createHash('sha256').update(readFileSync(resolve(here,name))).digest('hex')]));
    report.cliSha256 = createHash('sha256').update(readFileSync(bundle)).digest('hex');
    writeFileSync(output,JSON.stringify(report,null,2)+'\n');
  }
}
console.log(JSON.stringify({ passed: report?.passed, total: report?.total }));
