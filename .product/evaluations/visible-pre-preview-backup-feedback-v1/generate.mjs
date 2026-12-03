import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const revision='88afa53758cb78b4eaa0a4a668b05186a4e7214f';
const base='.product/evaluations/pre-preview-backup-feedback-v1/';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pins={
  'run.mjs':'b8f83333dfdd207ae685187ed706896bb5052d597f1300e41ad7a1b1fbf0d6b2',
  'preflight.mjs':'cd4d0b7e5ccba0121c34abbe438112aad3f7cf571515b030c3fdfd71f2b79d37'
};
const files={};
for (const [file,hash] of Object.entries(pins)) {
  const text=execFileSync('git',['show',revision+':'+base+file]).toString();
  assert.equal(sha(text),hash);
  files[file]=text;
}
function replace(file,old,value) {
  assert.equal(files[file].split(old).length,2,'One exact transformation: '+old.slice(0,60));
  files[file]=files[file].replace(old,value);
}
replace('run.mjs','import path from "node:path";', 'import path from "node:path";\nimport {comparison} from "./comparison.mjs";');
replace('run.mjs','const protocol = JSON.parse(await fs.readFile(new URL("./protocol.json", import.meta.url)));', `const selection=comparison(JSON.parse(await fs.readFile(releaseFile)).kind);
const protocol = JSON.parse(await fs.readFile(new URL(selection.protocol, import.meta.url)));`);
replace('run.mjs','({ignored:item.ignored,role:item.role?.value,name:item.name?.value})','({backendDOMNodeId:item.backendDOMNodeId,ignored:item.ignored,role:item.role?.value,name:item.name?.value})');
replace('run.mjs',"new URL('./'+id+'.json',import.meta.url)","new URL('../pre-preview-backup-feedback-v1/'+protocol.files[id],import.meta.url)");
replace('preflight.mjs','import path from "node:path";', 'import path from "node:path";\nimport {comparison} from "./comparison.mjs";');
replace('preflight.mjs','if (supplied.kind !== "One O107 pre-preview backup feedback discovery") throw Error("Exact O107 discovery release kind required");', 'const selection=comparison(supplied.kind);\n  if (protocol.releaseKind !== supplied.kind) throw Error("Released protocol mismatch");');
replace('preflight.mjs','new URL("./freeze.json", import.meta.url)', 'new URL(selection.freeze, import.meta.url)');
replace('preflight.mjs','if (supplied.candidateVerificationPath !== protocol.acceptedPackage || supplied.revision !== protocol.acceptedRevision) throw Error("Exact accepted O107 baseline required");', 'if (supplied.candidateVerificationPath !== protocol.candidatePackage) throw Error("Exact frozen O108 candidate receipt required");');
replace('preflight.mjs',base+'run.mjs','.product/evaluations/visible-pre-preview-backup-feedback-v1/run.mjs');
for (const [file,text] of Object.entries(files)) await fs.writeFile(new URL('./'+file,import.meta.url),text);
console.log(JSON.stringify({kind:'offline-O108-exact-journey-generation',sourceRevision:revision,inputHashes:pins,generatedHashes:Object.fromEntries(Object.entries(files).map(([file,text])=>[file,sha(text)])),browserLaunches:0,productExecutions:0}));
