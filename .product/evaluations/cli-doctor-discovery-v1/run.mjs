import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
const [source, revision, output] = process.argv.slice(2);
if (!source || !revision || !output) throw Error('Usage: node run.mjs SOURCE REVISION OUTPUT');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-doctor-discovery-'));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const snapshot = target => ({exists:fs.existsSync(target), parentExists:fs.existsSync(path.dirname(target)), bytes:fs.existsSync(target)?fs.readFileSync(target,'utf8'):null, entries:fs.existsSync(path.dirname(target))?fs.readdirSync(path.dirname(target)).sort():[]});
const bundle=path.join(source,'bin/promptdeck.mjs');
const results=[];
try {
 const emptyPath=path.join(root,'empty-path');fs.mkdirSync(emptyPath);
 const env={PATH:emptyPath,HOME:path.join(root,'home'),TMPDIR:path.join(root,'tmp'),LANG:'C.UTF-8'};
 fs.mkdirSync(env.HOME);fs.mkdirSync(env.TMPDIR);
 const run=(target,json=false)=>{const args=[bundle,'doctor','--library',target,...(json?['--json']:[])]; const p=spawnSync(process.execPath,args,{env,encoding:'utf8',timeout:15000});return {args,status:p.status,signal:p.signal,stdout:p.stdout,stderr:p.stderr,error:p.error?.message};};
 for(const [id,json] of [['absent-text',false],['absent-json',true]]) {
  const target=path.join(root,id,'library.json');const before=snapshot(target);const receipt=run(target,json);const after=snapshot(target);results.push({id,target,before,receipt,after});
 }
 const malformed=path.join(root,'malformed','library.json');fs.mkdirSync(path.dirname(malformed));fs.writeFileSync(malformed,'{"kind":"promptdeck.library","prompts": [ INVALID\n');
 for(const json of [false,true]) {const before=snapshot(malformed);const receipt=run(malformed,json);results.push({id:json?'malformed-json':'malformed-text',target:malformed,before,receipt,after:snapshot(malformed)});}
 const healthy=path.join(root,'healthy','library.json');fs.mkdirSync(path.dirname(healthy));fs.writeFileSync(healthy,results[0].after.bytes);
 for(const json of [false,true]) {const before=snapshot(healthy);const receipt=run(healthy,json);results.push({id:json?'healthy-json':'healthy-text',target:healthy,before,receipt,after:snapshot(healthy)});}
 const evidence={revision,source,evidenceType:'synthetic actual packaged CLI; no GUI or clipboard; absolute Node executable with owned empty child PATH',node:process.version,platform:process.platform,bundleSha256:hash(fs.readFileSync(bundle)),runnerSha256:hash(fs.readFileSync(new URL(import.meta.url))),results};
 fs.writeFileSync(output,JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify(results.map(r=>({id:r.id,status:r.receipt.status,beforeExists:r.before.exists,afterExists:r.after.exists,unchanged:r.before.bytes===r.after.bytes,stdout:r.receipt.stdout,stderr:r.receipt.stderr})),null,2));
} finally {fs.rmSync(root,{recursive:true,force:true}); if(fs.existsSync(root))throw Error('Owned synthetic root remains');}
