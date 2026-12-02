import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const [sourceRoot,revision,output]=process.argv.slice(2);
if(!sourceRoot||!revision||!output)throw Error('Usage: node run.mjs EXACT_SOURCE_ROOT EXACT_REVISION NEW_OUTPUT_JSON');
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(args,cwd=process.cwd(),options={})=>execFileSync('git',args,{cwd,...options});
const source=git(['show',revision+':scripts/product-rsi.mjs'],sourceRoot);
const raw=git(['show','dded753:.product/evaluations/backup-settings-browser-v1/candidate-first.json'],process.cwd(),{maxBuffer:4*1024*1024});
if(raw.length!==1440698||sha(raw)!=='7c16f26683934466b4a53c43dd1ebbb25853d0a0fdfe8ddd595cf91694667b56')throw Error('Original raw receipt mismatch');
const identity=['-c','user.name='+git(['config','user.name']).toString().trim(),'-c','user.email='+git(['config','user.email']).toString().trim()];
const binary=size=>{const b=Buffer.alloc(size);for(let i=0;i<size;i++)b[i]=i%256;return b;};
const fixtures=new Map([
 ['small.bin',binary(1024)],['under.bin',binary(1048575)],['boundary.bin',binary(1048576)],
 ['over-batch.bin',binary(1048577)],['limit.bin',binary(4194304)],['over-limit.bin',binary(4194305)],
 ['actual.bin',raw],['path with spaces.bin',binary(1048583)],['line\nbreak.bin',binary(1048585)]
]);
const specs=[
 ...['under.bin','boundary.bin','over-batch.bin','limit.bin','actual.bin','path with spaces.bin','line\nbreak.bin'].map(file=>({id:file.replace(/\W+/g,'-'),file,expected:'pass'})),
 {id:'mixed-group',file:'actual.bin',group:true,expected:'pass'},
 {id:'wrong-hash',file:'actual.bin',wrong:true,expected:'fail'},
 {id:'missing-blob',file:'absent.bin',missing:true,expected:'fail'},
 {id:'over-support-limit',file:'over-limit.bin',expected:'fail',resource:true},
 {id:'existing-lock',file:'small.bin',lock:true,expected:'fail'}
];
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'pd066-fixed-'));
const report={kind:'synthetic-real-ledger-cli-correctness',revision,checkerSha256:sha(source),node:process.version,fixtures:[...fixtures].map(([name,b])=>({name,bytes:b.length,sha256:sha(b)})),cases:[]};
try{
 await fs.mkdir(path.join(temp,'scripts'));await fs.mkdir(path.join(temp,'.product/rsi'),{recursive:true});
 await fs.writeFile(path.join(temp,'scripts/product-rsi.mjs'),source);
 for(const [file,b]of fixtures)await fs.writeFile(path.join(temp,'.product',file),b);
 git(['init','--quiet'],temp);git(['add','.'],temp);git([...identity,'commit','--quiet','-m','Seed disposable ledger evidence'],temp);
 const committed=git(['rev-parse','HEAD'],temp).toString().trim();
 const statePath=path.join(temp,'.product/rsi/state.json'),lockPath=path.join(temp,'.git/promptdeck-rsi.lock');
 const state=()=>({version:1,defaults:{minutes:5,iterations:1},sessions:[{openedAt:new Date().toISOString(),deadline:new Date(Date.now()+300000).toISOString(),maxIterations:1,iterations:['synthetic']}],completed:[],active:{id:'synthetic',startedAt:new Date().toISOString(),checkpoints:[]}});
 const checkpoint=(file,phase='remember')=>({phase,revision:committed,evidence:'.product/'+file,sha256:sha(fixtures.get(file)||Buffer.from('missing'))});
 const invoke=args=>{const r=spawnSync(process.execPath,['scripts/product-rsi.mjs',...args],{cwd:temp,encoding:'utf8',timeout:15000,maxBuffer:1024*1024});return {exitCode:r.status,errorCode:r.error?.code||null,stdout:r.stdout,stderr:r.stderr};};
 const snapshot=async()=>({state:sha(await fs.readFile(statePath)),git:git(['status','--porcelain=v1'],temp).toString(),refs:git(['show-ref'],temp).toString(),scratch:await fs.readdir(path.join(temp,'.product/rsi'))});
 for(const spec of specs){
  const fresh=state();if(spec.group)fresh.active.checkpoints=[checkpoint('small.bin')];
  await fs.writeFile(statePath,JSON.stringify(fresh));
  if(spec.missing)await fs.writeFile(path.join(temp,'.product',spec.file),'uncommitted missing evidence');
  if(spec.lock)await fs.writeFile(lockPath,'owned-other-writer-canary\n');
  const before=await snapshot();const phase=spec.group?'observe':'remember';
  const advance=invoke(['advance',phase,'.product/'+spec.file]);const after=await snapshot();
  const recorded=JSON.parse(await fs.readFile(statePath)).active.checkpoints.at(-1);
  const expected=checkpoint(spec.file,phase);
  const lockAfter=await fs.readFile(lockPath,'utf8').catch(()=>null);
  const advChecks={outcome:spec.wrong?advance.exitCode===0:spec.expected==='pass'?advance.exitCode===0:advance.exitCode!==0,
   exactRecorded:advance.exitCode===0?recorded.revision===committed&&recorded.sha256===expected.sha256&&recorded.evidence===expected.evidence:true,
   failedStateExact:advance.exitCode===0||before.state===after.state,
   refsExact:before.refs===after.refs,
   scratchClean:JSON.stringify(before.scratch)===JSON.stringify(after.scratch),
   lockOwnership:spec.lock?lockAfter==='owned-other-writer-canary\n':lockAfter===null,
   resourceReason:!spec.resource||/limit|4\s*MiB|4194304|size|large|exceed|maximum/i.test((advance.stderr||'').replaceAll('.product/'+spec.file,''))};
  if(spec.lock)await fs.unlink(lockPath);
  const historical=state();historical.active.checkpoints=spec.group?[checkpoint('small.bin'),checkpoint(spec.file,'observe')]:[checkpoint(spec.file)];
  if(spec.wrong)historical.active.checkpoints[0].sha256='0'.repeat(64);
  await fs.writeFile(statePath,JSON.stringify(historical));
  if(!spec.missing)await fs.writeFile(path.join(temp,'.product',spec.file),'UNCOMMITTED DIFFERENT BYTES');
  const checkBefore=await snapshot();const check=invoke(['check']);const checkAfter=await snapshot();
  const checkExpected=spec.lock?'pass':spec.expected;
  const checkChecks={outcome:checkExpected==='pass'?check.exitCode===0:check.exitCode!==0,readOnly:JSON.stringify(checkBefore)===JSON.stringify(checkAfter),resourceReason:!spec.resource||/limit|4\s*MiB|4194304|size|large|exceed|maximum/i.test((check.stderr||'').replaceAll('.product/'+spec.file,''))};
  report.cases.push({id:spec.id,expectedAdvance:spec.wrong?'pass':spec.expected,expectedCheck:checkExpected,advance,check,advanceChecks:advChecks,checkChecks,pass:[...Object.values(advChecks),...Object.values(checkChecks)].every(Boolean)});
  if(fixtures.has(spec.file))await fs.writeFile(path.join(temp,'.product',spec.file),fixtures.get(spec.file));
 }
}finally{await fs.rm(temp,{recursive:true,force:true});report.repositoryRemoved=true;}
report.passed=report.cases.filter(x=>x.pass).length;report.total=report.cases.length;
await fs.writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({passed:report.passed,total:report.total,repositoryRemoved:report.repositoryRemoved}));
