import fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const originalRevision = 'ed822bf77727370653dd9882c266ad0235528c7d';
const candidateRevision = 'eaf09d8ea1f310df31267b8a2e91c94ac284e447';
const parent = '.product/evaluations/pre-preview-backup-feedback-v1/candidate-holdout/';
const here = new URL('./', import.meta.url);
const sha = b => createHash('sha256').update(b).digest('hex');
const originals = {}, replacements = [];
async function original(name) {
  const bytes = execFileSync('git', ['show', originalRevision + ':' + parent + name]);
  if (!(await fs.readFile(parent + name)).equals(bytes)) throw Error('Original method changed: ' + name);
  originals[name] = sha(bytes); return bytes.toString();
}
function once(text, before, after, reason) {
  if (text.split(before).length !== 2) throw Error('Replacement must match exactly once: ' + reason);
  replacements.push({ reason, before, after }); return text.replace(before, after);
}
const protocol = JSON.parse(await original('protocol.json'));
for (const name of Object.keys(protocol.files)) await original(name);
const source = execFileSync('git', ['show', candidateRevision + ':src/shared/backup/validateBackup.ts'], { encoding: 'utf8' });
const matches = [...source.matchAll(/"Import failed because this backup contains conflicting records\.[^"\n]*"/g)];
if (matches.length !== 1) throw Error('Exact unique validator prefix literal required');
const prefix = JSON.parse(matches[0][0]) + ' ';
const details = protocol.longDiagnostic.expectedText;
protocol.longDiagnostic.originalDetails = details;
protocol.longDiagnostic.expectedText = prefix + details;
protocol.longDiagnostic.diagnosticCharacters = protocol.longDiagnostic.expectedText.length;
protocol.longDiagnostic.prefixAuthority = { candidateRevision, sourceSha256: sha(source), literal: matches[0][0], prefixCharacters: prefix.length };
await fs.writeFile(new URL('protocol.json', here), JSON.stringify(protocol, null, 2) + '\n');
let run = await original('run.mjs');
run = once(run, "import fs from 'node:fs/promises';", "import fs from 'node:fs/promises';\nimport { sampleGlyphSlice, glyphSliceCoverage } from './glyph-slice.mjs';", 'versioned glyph projection import');
run = once(run, "new URL(name, import.meta.url)", "new URL('../candidate-holdout/' + name, import.meta.url)", 'reuse exact original fixture files');
run = once(run, '  return locator.evaluate((element, { end, length }) => {', '  const original = await locator.evaluate((element, { end, length }) => {', 'retain original slice sampler unchanged');
run = once(run, '  }, { end, length: protocol.longDiagnostic.sliceLength });\n}', '  }, { end, length: protocol.longDiagnostic.sliceLength });\n  const glyph = await locator.evaluate(sampleGlyphSlice, { start: original.start, end: original.end });\n  return { ...original, glyph };\n}', 'attach separate glyph evidence without replacing original rects');
run = once(run, '  return sample.rects.length > 0 && sample.rects.every(r =>', '  return glyphSliceCoverage(sample) && sample.glyph.rects.length > 0 && sample.glyph.rects.every(r =>', 'same clipping and hit predicate on verified non-whitespace fragments');
let preflight = await original('preflight.mjs');
preflight = once(preflight, 'One O108 populated dirty-editor feedback holdout', 'One O108 calibrated populated dirty-editor feedback holdout', 'separate explicit release kind');
preflight = once(preflight, '.product/evaluations/pre-preview-backup-feedback-v1/candidate-holdout/run.mjs', '.product/evaluations/pre-preview-backup-feedback-v1/candidate-holdout-calibration-v2/run.mjs', 'versioned supervisor runner identity');
await fs.writeFile(new URL('run.mjs', here), run);
await fs.writeFile(new URL('preflight.mjs', here), preflight);
await fs.writeFile(new URL('generation.json', here), JSON.stringify({ kind: 'Prospective generated O108 slice and prefix calibration', originalRevision, candidateRevision,
  originalEvidence: 'd0726bd, original 20/22 unchanged', originals, replacements,
  prefix, prefixSourceSha256: sha(source), originalDetailsSha256: sha(details), correctedFullTextSha256: sha(protocol.longDiagnostic.expectedText),
  generated: { 'run.mjs': sha(run), 'preflight.mjs': sha(preflight), 'protocol.json': sha(JSON.stringify(protocol, null, 2) + '\n') },
  browserLaunches: 0, productRuntimeExecutions: 0 }, null, 2) + '\n');
console.log(JSON.stringify({ generated: true, prefixCharacters: prefix.length, detailsCharacters: details.length, fullCharacters: protocol.longDiagnostic.expectedText.length, runtime: false }));
