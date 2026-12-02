import { spawn } from 'node:child_process';
import { mkdtemp,mkdir,readFile,writeFile,rm,readdir,stat } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import { defaults,currentSettings,currentPrompt,incomingPrompt,backup,settingsCases } from './fixture.mjs';

const [cliArg,revision,output]=process.argv.slice(2);
if(!output)throw Error('Usage: run.mjs PACKAGED_CLI REVISION OUTPUT_JSON');
const cli=resolve(cliArg),here=dirname(fileURLToPath(import.meta.url));
const scenarioBytes=await readFile(resolve(here,'scenarios.json')),scenarios=JSON.parse(scenarioBytes);
const temporary=await mkdtemp('/tmp/pd064ind-'),children=new Set(),results=[];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const pause=milliseconds=>new Promise(done=>setTimeout(done,milliseconds));
let report;
function start(args,{cwd=temporary,env=process.env,observed=false}={}){
 const child=spawn(process.execPath,[...(observed?['--require',resolve(here,'observe-fs.cjs')]:[]),cli,...args],{cwd,env,stdio:['pipe','pipe','pipe']});
 children.add(child);let stdout='',stderr='';
 child.stdout.on('data',data=>{stdout+=data;});child.stderr.on('data',data=>{stderr+=data;});
 const completion=new Promise((done,reject)=>{child.on('error',reject);child.on('close',(status,signal)=>{children.delete(child);done({status,signal,stdout,stderr});});});
 return {child,completion};
}
async function readEvents(file){
 try{return(await readFile(file,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);}
 catch(error){if(error.code==='ENOENT')return[];throw error;}
}
async function snapshot(directory){
 const result={};
 for(const name of(await readdir(directory)).sort()){
  const file=resolve(directory,name);
  if((await stat(file)).isDirectory())result[name]=await snapshot(file);
  else{const bytes=await readFile(file);result[name]={bytes:bytes.toString('base64'),sha256:hash(bytes)};}
 }
 return result;
}
try{
 const setup=resolve(temporary,'setup');await mkdir(setup);
 const seedLibrary=resolve(setup,'library.json'),seedBackup=resolve(setup,'initial.json');
 const initialBackup={kind:'promptdeck.backup',schemaVersion:1,appVersion:'0.1.0',exportedAt:'2026-01-01T00:00:00.000Z',data:{prompts:[currentPrompt],settings:currentSettings}};
 await writeFile(seedBackup,JSON.stringify(initialBackup));
 const seedEnv={...process.env,PROMPTDECK_LIBRARY:seedLibrary,PROMPTDECK_HOME:resolve(setup,'safe-home')};
 const seedJob=start(['import',seedBackup,'--mode','replace','--library',seedLibrary],{env:seedEnv});seedJob.child.stdin.end();
 const seedReceipt=await seedJob.completion;if(seedReceipt.status!==0)throw Error('Valid initial fixture import failed');
 const seedBytes=await readFile(seedLibrary),seedPayload=JSON.parse(seedBytes);
 for(const scenario of scenarios){
  const directory=resolve(temporary,scenario.id),storage=resolve(directory,'storage');await mkdir(storage,{recursive:true});
  const library=resolve(storage,'library.json'),input=resolve(directory,'private-backup.json'),log=resolve(directory,'access.jsonl');
  if(!scenario.missing)await writeFile(library,seedBytes);
  const raw=backup(structuredClone(settingsCases[scenario.settings]),scenario.legacy);
  const inputBytes=Buffer.from(JSON.stringify(raw));await writeFile(input,inputBytes);
  const before=await snapshot(storage);
  const env={...process.env,PROMPTDECK_LIBRARY:library,PROMPTDECK_HOME:resolve(storage,'fallback-home'),PD064_STORAGE:storage,PD064_ACCESS:log};
  const args=['import',...(scenario.source==='stdin'?['--stdin']:[input]),'--mode',scenario.mode,...(scenario.dry?['--dry-run','--json']:[]),'--library',library];
  const job=start(args,{cwd:directory,env,observed:true});
  job.child.stdin.end(scenario.source==='stdin'?inputBytes:Buffer.from('unused file-route stdin'));
  const receipt=await job.completion,events=await readEvents(log),after=await snapshot(storage);
  let persisted;try{persisted=JSON.parse(await readFile(library,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
  const mutations=events.filter(event=>/^(writeFileSync|appendFileSync|mkdirSync|mkdtempSync|rmdirSync|unlinkSync|rmSync|renameSync)/.test(event.method));
  const checks={inputBackupExact:Buffer.compare(inputBytes,await readFile(input))===0};
  let exportReceipt,exported,printReceipt;
  if(scenario.expect==='reject'){
   checks.rejected=receipt.status!==0;
   checks.actionable=/settings|preferences|favoritePromptIdsByHost|rememberVariableValues|insertionMode/i.test(receipt.stderr)&&/invalid|malformed|must|valid|merge.safe|cannot|expected/i.test(receipt.stderr);
   checks.noSuccess=receipt.stdout===''&&!/Imported \(/.test(receipt.stderr);
   checks.namespaceExact=isDeepStrictEqual(before,after);
   checks.noMutationAttempts=mutations.length===0;
   checks.missingStaysAbsent=!scenario.missing||persisted===undefined;
  }else if(scenario.expect==='dry-safe'){
   let plan;try{plan=JSON.parse(receipt.stdout);}catch{}
   checks.success=receipt.status===0;
   checks.safePlan=plan?.mode==='merge-safe'&&typeof plan.newPromptCount==='number';
   checks.namespaceExact=isDeepStrictEqual(before,after);
   checks.noMutationAttempts=mutations.length===0;
  }else{
   checks.success=receipt.status===0&&/Imported \(/.test(receipt.stderr);
   const actual=persisted?.prompts.find(prompt=>prompt.id===incomingPrompt.id);
   checks.exactIncomingPrompt=isDeepStrictEqual(actual,incomingPrompt);
   checks.previousPromptMode=scenario.mode==='replace'
    ?!persisted?.prompts.some(prompt=>prompt.id===currentPrompt.id)
    :scenario.missing||isDeepStrictEqual(persisted?.prompts.find(prompt=>prompt.id===currentPrompt.id),seedPayload.prompts.find(prompt=>prompt.id===currentPrompt.id));
   let expected;
   if(scenario.expect==='safe')expected=scenario.missing?defaults:currentSettings;
   else if(scenario.settings==='omitted')expected=scenario.mode==='replace'?defaults:currentSettings;
   else expected={...defaults,...settingsCases[scenario.settings],telemetryEnabled:false};
   checks.settingsExact=isDeepStrictEqual(persisted?.settings,expected);
   const exportJob=start(['export','--library',library],{env});exportJob.child.stdin.end();exportReceipt=await exportJob.completion;
   try{exported=JSON.parse(exportReceipt.stdout);}catch{}
   checks.exportExact=exportReceipt.status===0&&isDeepStrictEqual(exported?.data.prompts,persisted.prompts)&&isDeepStrictEqual(exported?.data.settings,persisted.settings);
   const printJob=start(['print','/incoming-owned-alias','--exact','--library',library],{env});printJob.child.stdin.end();printReceipt=await printJob.completion;
   checks.reuseExact=printReceipt.status===0&&printReceipt.stdout===incomingPrompt.body;
  }
  checks.nativeStream=scenario.source!=='stdin'||events.some(event=>event.role==='stdin');
  results.push({id:scenario.id,scenario,args,receipt,input:raw,events,mutations,before,after,persisted,exportReceipt,exported,printReceipt,checks,pass:Object.values(checks).every(Boolean)});
 }
 report={evidenceType:'synthetic independent actual CLI settings import preflight',revision,node:process.version,cliSha256:hash(await readFile(cli)),seedSha256:hash(seedBytes),scenariosSha256:hash(scenarioBytes),results,passed:results.filter(row=>row.pass).length,total:results.length};
}catch(error){report={revision,incomplete:true,error:String(error.stack||error),results};}
finally{
 for(const child of children){child.stdin.destroy();child.kill('SIGTERM');}await pause(50);await rm(temporary,{recursive:true,force:true});
 report.temporaryRemoved=true;report.childrenRemaining=children.size;
 report.scripts=Object.fromEntries(await Promise.all(['run.mjs','observe-fs.cjs','fixture.mjs','scenarios.json'].map(async name=>[name,hash(await readFile(resolve(here,name)))])));
 const bytes=Buffer.from(JSON.stringify(report)),compressed=gzipSync(bytes),rawPath=output.replace(/\.json$/,'.raw.json.gz');await writeFile(rawPath,compressed);
 const summary={...report,results:report.results.map(({before,after,persisted,exported,input,...row})=>({...row,beforeSha256:hash(JSON.stringify(before)),afterSha256:hash(JSON.stringify(after)),inputSha256:hash(JSON.stringify(input)),persistedSha256:persisted?hash(JSON.stringify(persisted)):null})),raw:{path:rawPath.split('/').at(-1),decodedSha256:hash(bytes),compressedSha256:hash(compressed)}};
 await writeFile(output,JSON.stringify(summary,null,2)+'\n');
}
console.log(JSON.stringify({output,passed:report.passed,total:report.total,incomplete:report.incomplete,error:report.error}));
