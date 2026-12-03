// Prospective observer only; separately frozen explicit runtime release required.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { released, sha } from './release.mjs';
import { exact, scope, classify, exactMinor } from '../../cli-edit-complete-target-discovery-v1/gates.mjs';
import { comparable, fixedChecks } from './gates.mjs';
const [releasePath, output] = process.argv.slice(2);
if (!releasePath || !output) throw Error('RELEASE_JSON NEW_RAW_JSON required');
const release = await released(releasePath);
const fixed = JSON.parse(fs.readFileSync(new URL('./protocol.json',import.meta.url)));
const baselineURL = new URL(fixed.baselineProtocolPath,import.meta.url);
const protocol = JSON.parse(fs.readFileSync(baselineURL));
const fixture = JSON.parse(fs.readFileSync(new URL(protocol.fixturePath,baselineURL)));
fs.closeSync(fs.openSync(output,'wx',0o600));
const ownedRoot = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()),'pd104-exact-edit-'));
const deadline = Date.now()+protocol.limits.overallMs;
const report = { kind:fixed.kind, release, ownedRoot, cases:[], outcome:'incomplete', cleanup:{} };
function save() {
  const bytes = JSON.stringify(report,null,2)+'\n';
  if (Buffer.byteLength(bytes)>protocol.limits.rawBytes) throw Error('512 KiB cap; first prior partial retained');
  fs.writeFileSync(output,bytes);
}
function tree(directory) {
  return fs.readdirSync(directory).sort().map(name=>{
    const file=path.join(directory,name), stat=fs.lstatSync(file);
    if(stat.isSymbolicLink()) throw Error('Unexpected owned symlink');
    return stat.isDirectory()?{name,children:tree(file)}:{name,sha256:sha(fs.readFileSync(file)),mode:stat.mode&0o777};
  });
}
function snapshot(library,directory) {
  const raw=fs.readFileSync(library), bytes=raw.toString('utf8'), utf8Lossless=Buffer.from(bytes,'utf8').equals(raw); let data,parseError;
  try { if(!utf8Lossless) throw Error('Stored bytes are not lossless UTF-8'); data=JSON.parse(bytes); } catch(error) { parseError=String(error); }
  return {bytes,base64:raw.toString('base64'),byteLength:raw.length,sha256:sha(raw),utf8Lossless,data,parseError,mtimeNs:fs.statSync(library,{bigint:true}).mtimeNs.toString(),tree:tree(directory)};
}
function command(record,args,environment) {
  const remaining=deadline-Date.now(); if(remaining<=0) throw Error('Overall30s cap');
  const argv=[release.bundle,...args,'--library',record.libraryPath];
  const pending={executable:process.execPath,argv,stdin:'ignore'};
  record.processes.push(pending); save();
  const child=spawnSync(process.execPath,argv,{cwd:record.directory,env:environment,stdio:['ignore','pipe','pipe'],timeout:Math.min(protocol.limits.processMs,remaining),killSignal:'SIGKILL',maxBuffer:protocol.limits.streamBytes});
  const stdout=child.stdout??Buffer.alloc(0), stderr=child.stderr??Buffer.alloc(0);
  Object.assign(pending,{pid:child.pid,status:child.status,signal:child.signal,stdout:stdout.toString('utf8'),stderr:stderr.toString('utf8'),stdoutBase64:stdout.toString('base64'),stderrBase64:stderr.toString('base64'),stdoutSha256:sha(stdout),stderrSha256:sha(stderr),stdoutBytes:stdout.length,stderrBytes:stderr.length,error:child.error?{code:child.error.code,message:child.error.message}:undefined,reaped:Number.isInteger(child.status)||Boolean(child.signal)});
  save();
  if(child.error||child.signal||!Number.isInteger(child.status)) throw Error('Owned subprocess incomplete/bounded stop; exact receipt retained');
  return pending;
}
function readControl(record,token,body,environment) {
  const receipt=command(record,['print',token,'--exact'],environment);
  return {token,expectedBody:body,receipt,passed:receipt.status===0&&receipt.stdoutBase64===Buffer.from(body,'utf8').toString('base64')&&receipt.stderrBytes===0};
}
try {
  save();
  for(const scenario of protocol.cases) {
    if(Date.now()>=deadline) throw Error('Overall30s before lane');
    const directory=path.join(ownedRoot,scenario.id); fs.mkdirSync(directory,{mode:0o700});
    const record={id:scenario.id,token:scenario.token,directory,libraryPath:path.join(directory,'library.json'),processes:[],phase:'seed'};
    report.cases.push(record); save();
    for(const name of ['home','tmp','empty-path']) fs.mkdirSync(path.join(directory,name),{mode:0o700});
    const environment={HOME:path.join(directory,'home'),TMPDIR:path.join(directory,'tmp'),PATH:path.join(directory,'empty-path'),LANG:'C.UTF-8',EDITOR:'',VISUAL:''};
    const input=structuredClone(fixture.library);
    if(scenario.literalId) {
      input.prompts.push(structuredClone(fixture.literalPrompts.find(prompt=>prompt.id===scenario.literalId)));
      record.literalOwnerCount=input.prompts.filter(prompt=>prompt.command===scenario.token||prompt.aliases.includes(scenario.token)||prompt.id===scenario.token).length;
      if(record.literalOwnerCount!==1) throw Error('Synthetic complete literal owner is not unique');
    }
    fs.writeFileSync(record.libraryPath,JSON.stringify(input,null,2)+'\n',{mode:0o600});
    record.before=snapshot(record.libraryPath,directory);
    if(!exact(input,record.before.data)) throw Error('Owned exact initial file mismatch');
    record.preRead=readControl(record,scenario.readToken,scenario.readBody,environment);
    record.afterRead=snapshot(record.libraryPath,directory);
    record.readPreflight=record.preRead.passed&&record.afterRead.base64===record.before.base64&&record.afterRead.sha256===record.before.sha256&&record.afterRead.byteLength===record.before.byteLength&&record.afterRead.mtimeNs===record.before.mtimeNs&&equal(record.afterRead.tree,record.before.tree);
    if(!record.readPreflight) throw Error('Actual exact read control/setup failed; first lane retained');
    record.phase='edit'; record.edit=command(record,['edit',scenario.token,'--content',protocol.marker,'--minor'],environment);
    record.after=snapshot(record.libraryPath,directory);
    if(!comparable(record)) {
      record.observation='completed-with-unreadable-library'; save();
      throw Error('Completed action left unreadable library; product outcome retained, readback incomplete');
    }
    record.scope=scope(record.before.data,record.after.data);
    record.observation=classify(record,scenario,protocol.marker); save();
    const unrelated=record.after.data.prompts.find(prompt=>prompt.id==='unrelated-owner');
    const current=record.after.data.prompts.find(prompt=>prompt.id==='incident-owner');
    if(!unrelated||!current) throw Error('Completed action removed required readback owner; actual scope retained');
    record.unrelatedRead=readControl(record,'/unrelated',fixture.library.prompts.find(prompt=>prompt.id==='unrelated-owner').body,environment);
    record.currentRead=readControl(record,'/incident',current.versions.find(version=>version.id===current.defaultVersionId)?.content,environment);
    if(scenario.literalId) record.literalRead=readControl(record,scenario.literalId,record.after.data.prompts.find(prompt=>prompt.id===scenario.literalId)?.body,environment);
    record.final=snapshot(record.libraryPath,directory);
    record.checks={readPreflight:record.readPreflight,reportedActionCaptured:Number.isInteger(record.edit.status),completeStoredReadback:record.after.data.prompts.length===input.prompts.length,
      knownAndUnrelatedReadable:record.unrelatedRead.passed&&record.currentRead.passed&&(!record.literalRead||record.literalRead.passed),
      unrelatedExact:exact(unrelated,input.prompts.find(prompt=>prompt.id==='unrelated-owner')),settingsExact:exact(record.after.data.settings,input.settings),
      readbacksWriteNothing:record.final.base64===record.after.base64&&record.final.sha256===record.after.sha256&&record.final.byteLength===record.after.byteLength&&record.final.mtimeNs===record.after.mtimeNs&&equal(record.final.tree,record.after.tree),
      normalMinorPositive:scenario.id!=='ordinary-whole-target-control'||(record.edit.status===0&&exactMinor(input,record.after.data,'incident-owner',protocol.marker)),
      noProcessFault:record.processes.every(receipt=>receipt.reaped&&Number.isInteger(receipt.status)&&!receipt.signal&&!receipt.error),withinDeadline:Date.now()<deadline};
    Object.assign(record.checks,fixedChecks(record,scenario,protocol.marker));
    record.complete=Object.values(record.checks).every(value=>value===true); record.phase='observed'; save();
    if(!record.complete) throw Error('First incomplete/failed control stops; observed product outcome kept separately');
  }
  report.outcome='observed';
} catch(error) {
  report.failure=String(error); process.exitCode=1;
  const current=report.cases.at(-1);
  if(current&&fs.existsSync(current.libraryPath)) try {current.faultSnapshot=snapshot(current.libraryPath,current.directory);} catch(fault) {current.faultSnapshotError=String(fault);}
}
finally {
  report.observationDeadlineMet=Date.now()<deadline;
  try { fs.rmSync(ownedRoot,{recursive:true});report.cleanup.rootAbsent=!fs.existsSync(ownedRoot); } catch(error) {report.cleanup.error=String(error);}
  report.cleanup.allDirectChildrenReaped=report.cases.every(record=>record.processes.every(receipt=>receipt.reaped===true));
  report.cleanup.deadlineMet=Date.now()<deadline;
  if(!report.cleanup.rootAbsent||!report.cleanup.allDirectChildrenReaped||!report.cleanup.deadlineMet) process.exitCode=1;
  save();
}
