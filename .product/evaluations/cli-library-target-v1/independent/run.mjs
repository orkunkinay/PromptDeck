import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir, mkdtemp, rm, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';

const [cliArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs PACKAGED_CLI REVISION OUTPUT_JSON');
const cli = resolve(cliArg), here = dirname(fileURLToPath(import.meta.url));
const scenariosBytes = await readFile(resolve(here, 'scenarios.json'));
const scenarios = JSON.parse(scenariosBytes);
const temporary = await mkdtemp('/tmp/pd058ind-'), children = new Set(), results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
let report;
function start(args, options = {}) {
  const child = spawn(process.execPath, [...(options.observed ? ['--require', resolve(here, 'observe-fs.cjs')] : []), cli, ...args], {
    cwd: options.cwd ?? temporary, env: options.env ?? process.env,
    stdio: ['pipe', 'pipe', 'pipe']
  });
  children.add(child);
  let stdout = '', stderr = '', exited = false;
  child.stdout.on('data', data => { stdout += data; });
  child.stderr.on('data', data => { stderr += data; });
  const completion = new Promise((done, reject) => {
    child.on('error', reject);
    child.on('close', (status, signal) => {
      exited = true; children.delete(child);
      done({ status, signal, stdout, stderr });
    });
  });
  return { child, completion, exited: () => exited };
}
const readLog = async file => {
  try { return (await readFile(file, 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
};
async function snapshot(directory) {
  const output = {};
  for (const name of (await readdir(directory)).sort()) {
    const file = resolve(directory, name);
    if ((await stat(file)).isDirectory()) output[name] = await snapshot(file);
    else {
      const bytes = await readFile(file);
      output[name] = { bytes: bytes.toString('base64'), sha256: hash(bytes) };
    }
  }
  return output;
}
try {
  const fixture = resolve(temporary, 'fixtures'); await mkdir(fixture);
  const seedFiles = {};
  for (const [role, command] of [['fallback', '/fallback-owned'], ['a', '/selected-a'], ['b', '/selected-b'], ['incoming', '/incoming-only']]) {
    const file = resolve(fixture, role + '.json');
    const env = { ...process.env, PROMPTDECK_LIBRARY: file, PROMPTDECK_HOME: resolve(temporary, 'safe-home') };
    const job = start(['add', command, '--content', 'EXACT-' + role + '-BODY\n', '--title', 'Independent ' + role, '--library', file], {env});
    job.child.stdin.end();
    const receipt = await job.completion;
    if (receipt.status !== 0) throw Error('Seed failed for ' + role + ': ' + receipt.stderr);
    seedFiles[role] = await readFile(file);
  }
  const incomingFile = resolve(fixture, 'incoming.json');
  const exportProcess = start(['export', '--library', incomingFile], {env:{...process.env,PROMPTDECK_LIBRARY:incomingFile,PROMPTDECK_HOME:resolve(temporary,'safe-home')}});
  exportProcess.child.stdin.end();
  const exportReceipt = await exportProcess.completion;
  if (exportReceipt.status !== 0) throw Error('Actual backup export failed');
  const backupBytes = Buffer.from(exportReceipt.stdout);
  for (const scenario of scenarios) {
    const directory = resolve(temporary, scenario.id); await mkdir(directory);
    const paths = {
      fallback: resolve(directory, 'fallback/library.json'), a: resolve(directory, 'a/library.json'),
      b: resolve(directory, 'b/library.json'), dash: resolve(directory, '--selected-file'),
      backup: resolve(directory, 'incoming-backup.json')
    };
    for (const role of ['fallback','a','b']) {
      await mkdir(dirname(paths[role]), {recursive:true});
      await writeFile(paths[role], seedFiles[role]);
    }
    await writeFile(paths.dash, seedFiles.a);
    await writeFile(paths.backup, backupBytes);
    const before = await snapshot(directory), log = resolve(temporary, scenario.id + '-events.jsonl');
    const watches = {
      fallback: dirname(paths.fallback), a: dirname(paths.a), b: dirname(paths.b),
      dash: paths.dash, backup: paths.backup, home: resolve(directory, 'safe-home')
    };
    const env = {...process.env,PROMPTDECK_LIBRARY:paths.fallback,PROMPTDECK_HOME:resolve(directory,'safe-home'),PD058_LOG:log,PD058_WATCHES:JSON.stringify(watches)};
    const args = scenario.args.map(value=>value.replace(/\{(fallback|a|b|backup)\}/g,(_,key)=>paths[key]));
    const job = start(args,{observed:true,cwd:directory,env});
    let bytesSent=0, observedHeldRead=false, killedForRead=false, timeout=false;
    if (scenario.held) {
      const deadline=Date.now()+4000;
      while(!job.exited()){
        const events=await readLog(log);
        if(events.some(event=>event.role==='stdin')){
          observedHeldRead=true;
          if(scenario.expect==='reject'){
            killedForRead=true;
            job.child.kill('SIGTERM');
          } else {
            bytesSent=backupBytes.length;
            job.child.stdin.end(backupBytes);
          }
          break;
        }
        if(Date.now()>deadline){timeout=true;job.child.kill('SIGTERM');break;}
        await pause(10);
      }
    } else job.child.stdin.end();
    const receipt=await job.completion;
    const events=await readLog(log), after=await snapshot(directory);
    const changedRoles=[];
    for(const role of ['fallback','a','b','dash']){
      const previous=role==='dash'?before['--selected-file']:before[role]['library.json'];
      const current=role==='dash'?after['--selected-file']:after[role]?.['library.json'];
      if(!isDeepStrictEqual(previous,current))changedRoles.push(role);
    }
    let parsedDoctor;
    try{parsedDoctor=JSON.parse(receipt.stdout);}catch{}
    const checks={noTimeout:!timeout,sourceBackupExact:isDeepStrictEqual(before['incoming-backup.json'],after['incoming-backup.json'])};
    if(scenario.expect==='reject'){
      checks.nonzero=receipt.status!==0;
      checks.actionableError=/library/i.test(receipt.stderr)&&/path|value|argument|required|empty|missing/i.test(receipt.stderr);
      checks.noSuccess=receipt.stdout===''&&!/Imported|Updated|Added|Removed|Deleted/i.test(receipt.stderr);
      checks.exactNamespace=isDeepStrictEqual(before,after);
      checks.noFallbackAccess=!events.some(event=>event.role==='fallback'||event.role==='home');
      checks.noOtherStorageAccess=!events.some(event=>['a','b','dash','backup'].includes(event.role));
      checks.noPrivateInputRead=!observedHeldRead&&bytesSent===0;
    }else{
      checks.success=receipt.status===0&&receipt.signal===null;
      if(scenario.expect==='replace'){
        checks.onlyChosenTarget=changedRoles.length===1&&changedRoles[0]===scenario.target;
        const final=JSON.parse(await readFile(paths[scenario.target],'utf8'));
        checks.exactIncoming=final.prompts.some(prompt=>prompt.command==='/incoming-only'&&prompt.body==='EXACT-incoming-BODY\n')&&!final.prompts.some(prompt=>['/fallback-owned','/selected-a','/selected-b'].includes(prompt.command));
        checks.importReceipt=/Imported \(replace\)/.test(receipt.stderr);
        if(scenario.held)checks.actualPrivateInputRead=observedHeldRead&&bytesSent===backupBytes.length;
      }else{
        checks.noMutation=isDeepStrictEqual(before,after);
        if(scenario.expect==='doctor'){
          checks.exactSelectedPath=parsedDoctor?.libraryPath===paths[scenario.target];
          checks.noFallbackAccess=!events.some(event=>event.role==='fallback'||event.role==='home');
          checks.chosenRead=events.some(event=>event.role===scenario.target);
        }else{
          checks.noStorageAccess=events.length===0;
          checks.expectedOutput=scenario.expect==='help'?/Usage:/.test(receipt.stdout):/^\d+\.\d+\.\d+\n$/.test(receipt.stdout);
        }
      }
    }
    results.push({id:scenario.id,scenario,args,receipt,events,before,after,changedRoles,bytesSent,observedHeldRead,killedForRead,checks,pass:Object.values(checks).every(Boolean)});
  }
  report={evidenceType:'synthetic independent actual packaged CLI target ownership',revision,node:process.version,cliSha256:hash(await readFile(cli)),fixtureSha256:Object.fromEntries(Object.entries(seedFiles).map(([key,bytes])=>[key,hash(bytes)])),backupSha256:hash(backupBytes),scenariosSha256:hash(scenariosBytes),results,passed:results.filter(result=>result.pass).length,total:results.length};
}catch(error){report={revision,incomplete:true,error:String(error.stack||error),results};}
finally{
  for(const child of children){child.stdin.destroy();child.kill('SIGTERM');}
  await pause(50);await rm(temporary,{recursive:true,force:true});
  report.temporaryRemoved=true;report.childrenRemaining=children.size;
  report.scripts=Object.fromEntries(await Promise.all(['run.mjs','observe-fs.cjs','scenarios.json'].map(async name=>[name,hash(await readFile(resolve(here,name)))])));
  const rawBytes=Buffer.from(JSON.stringify(report)),compressed=gzipSync(rawBytes);
  const rawPath=output.replace(/\.json$/,'.raw.json.gz');
  await writeFile(rawPath,compressed);
  const summary={...report,results:report.results.map(({before,after,...result})=>({...result,beforeSha256:hash(JSON.stringify(before)),afterSha256:hash(JSON.stringify(after))})),raw:{path:rawPath.split('/').at(-1),decodedSha256:hash(rawBytes),compressedSha256:hash(compressed)}};
  await writeFile(output,JSON.stringify(summary,null,2)+'\n');
}
console.log(JSON.stringify({output,passed:report.passed,total:report.total,incomplete:report.incomplete,error:report.error}));
