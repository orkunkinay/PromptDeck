import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const revision='94d2ba22b51eac0315bb3b77ecaf48a8d937bf8a';
const base='.product/evaluations/visible-pre-preview-backup-feedback-v1/';
const pins={
  'run.mjs':'9dc489d40cc1579ea294064d7529d02d84fc9f07dff66f34234f396507fee64a',
  'preflight.mjs':'84327b35fff2cc8e503c4067429628873f716a241925dac47001a38d9c0befdc',
  'gates.mjs':'4c2d0e9abc44a710e147258ba4fabca6812a582efaff90e296bd4d1d59fa8c62'
};
const sha=value=>createHash('sha256').update(value).digest('hex');
const hashes={};
for (const [name,pin] of Object.entries(pins)) {
  let text=execFileSync('git',['show',revision+':'+base+name]).toString();
  assert.equal(sha(text),pin);
  if (name==='run.mjs') text=text
    .replace('"../settings-only-backup-restore-v1/transport/visibility.mjs"','"./visibility-v2.mjs"')
    .replace('"./preflight.mjs"','"./preflight-v2.mjs"')
    .replace('"./gates.mjs"','"./gates-v2.mjs"');
  if (name==='gates.mjs') text=text.replace("'../settings-only-backup-restore-v1/transport/visibility.mjs'","'./visibility-v2.mjs'");
  if (name==='preflight.mjs') text=text.replace(base+'run.mjs',base+'run-v2.mjs');
  text=text.replace('"./comparison.mjs"','"./comparison-v2.mjs"');
  const target=name.replace('.mjs','-v2.mjs');
  await fs.writeFile(new URL('./'+target,import.meta.url),text);
  hashes[target]=sha(text);
}
console.log(JSON.stringify({kind:'offline-O108-glyph-visibility-generation',sourceRevision:revision,inputHashes:pins,generatedHashes:hashes,browserLaunches:0}));
