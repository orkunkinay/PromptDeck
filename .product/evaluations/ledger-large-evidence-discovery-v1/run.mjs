import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root=process.cwd();
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(args,cwd=root,options={})=>execFileSync('git',args,{cwd,...options});
const source=git(['show','dded753:scripts/product-rsi.mjs']);
const original=git(['show','dded753:.product/evaluations/backup-settings-browser-v1/candidate-first.json'],root,{maxBuffer:4*1024*1024});
const identity=['-c','user.name='+git(['config','user.name']).toString().trim(),'-c','user.email='+git(['config','user.email']).toString().trim()];
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'pd-ledger-large-discovery-'));
const report={kind:'synthetic-disposable-ledger-discovery',scriptRevision:git(['rev-parse','dded753']).toString().trim(),scriptSha256:sha(source),originalEvidence:{bytes:original.length,sha256:sha(original)},node:process.version,cases:[]};
try{
 await fs.mkdir(path.join(temp,'scripts'));await fs.mkdir(path.join(temp,'.product/rsi'),{recursive:true});await fs.writeFile(path.join(temp,'scripts/product-rsi.mjs'),source);
 git(['init','--quiet'],temp);
 const files=[['small',Buffer.alloc(1024,65)],['boundary',Buffer.alloc(1048576,66)],['over-boundary',Buffer.alloc(1048577,67)],['actual-raw',original]];
 for(const [name,bytes]of files)await fs.writeFile(path.join(temp,'.product',name+'.bin'),bytes);
 git(['add','.'],temp);git([...identity,'commit','--quiet','-m','Seed disposable evidence fixture'],temp);const revision=git(['rev-parse','HEAD'],temp).toString().trim();
 const state=()=>({version:1,defaults:{minutes:5,iterations:1},sessions:[{openedAt:new Date().toISOString(),deadline:new Date(Date.now()+300000).toISOString(),maxIterations:1,iterations:['synthetic']}],completed:[],active:{id:'synthetic',startedAt:new Date().toISOString(),checkpoints:[]}});
 const statePath=path.join(temp,'.product/rsi/state.json');
 const invoke=args=>{const result=spawnSync(process.execPath,['scripts/product-rsi.mjs',...args],{cwd:temp,encoding:'utf8'});return {exitCode:result.status,stdout:result.stdout,stderr:result.stderr};};
 for(const [name,bytes]of files){const evidence='.product/'+name+'.bin';const fresh=state();await fs.writeFile(statePath,JSON.stringify(fresh));const before=await fs.readFile(statePath);const advance=invoke(['advance','remember',evidence]);const unchanged=sha(await fs.readFile(statePath))===sha(before);let scalar;try{const recovered=git(['cat-file','blob',revision+':'+evidence],temp);scalar={ok:true,bytes:recovered.length,sha256:sha(recovered)};}catch(error){scalar={ok:false,code:error.code};}
 const historical=state();historical.active.checkpoints=[{phase:'remember',revision,evidence,sha256:sha(bytes)}];await fs.writeFile(statePath,JSON.stringify(historical));const checkBefore=sha(await fs.readFile(statePath));const check=invoke(['check']);report.cases.push({name,bytes:bytes.length,sha256:sha(bytes),advance,failedAdvanceStateUnchanged:advance.exitCode===0?null:unchanged,check,checkStateUnchanged:checkBefore===sha(await fs.readFile(statePath)),defaultScalar:scalar,lockRemaining:await fs.stat(path.join(temp,'.git/promptdeck-rsi.lock')).then(()=>true,()=>false)});
 }
}finally{await fs.rm(temp,{recursive:true,force:true});report.disposableRepositoryRemoved=true;}
console.log(JSON.stringify(report,null,2));
