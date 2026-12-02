import { spawn } from 'node:child_process';
import { mkdtemp,mkdir,readFile,writeFile,rm,readdir,stat } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';

const [cliArg,revision,output]=process.argv.slice(2);
if(!output)throw Error('Usage: run.mjs PACKAGED_CLI REVISION OUTPUT_JSON');
const cli=resolve(cliArg),here=dirname(fileURLToPath(import.meta.url));
const scenarioBytes=await readFile(resolve(here,'scenarios.json')),scenarios=JSON.parse(scenarioBytes);
const temporary=await mkdtemp('/tmp/pd060ind-'),children=new Set(),results=[];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const pause=milliseconds=>new Promise(done=>setTimeout(done,milliseconds));
const quote=value=>"'"+value.replace(/'/g,"'\\''")+"'";
let report;
function start(args,{cwd=temporary,env=process.env,observed=false}={}){
  const child=spawn(process.execPath,[...(observed?['--require',resolve(here,'observe-fs.cjs')]:[]),cli,...args],{cwd,env,stdio:['pipe','pipe','pipe']});
  children.add(child);let stdout='',stderr='',exited=false;
  child.stdout.on('data',data=>{stdout+=data;});child.stderr.on('data',data=>{stderr+=data;});
  const completion=new Promise((done,reject)=>{child.on('error',reject);child.on('close',(status,signal)=>{exited=true;children.delete(child);done({status,signal,stdout,stderr});});});
  return {child,completion,exited:()=>exited};
}
const lines=async file=>{
  try{return(await readFile(file,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);}
  catch(error){if(error.code==='ENOENT')return[];throw error;}
};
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
  const seedFile=resolve(temporary,'authored-seed.json');
  const seedEnv={...process.env,PROMPTDECK_LIBRARY:seedFile,PROMPTDECK_HOME:resolve(temporary,'safe-home')};
  for(const args of [
    ['add','/review-owned','--content','AUTHORED-V1\n','--title','Owned authored prompt','--alias','/owned-review','--tags','owned,review','--desc','Preserve metadata'],
    ['edit','/review-owned','--content','AUTHORED-V2\n'],
    ['add','/other-owned','--content','OTHER-UNCHANGED\n']
  ]){
    const child=start([...args,'--library',seedFile],{env:seedEnv});child.child.stdin.end();
    const receipt=await child.completion;if(receipt.status!==0)throw Error('Seed command failed: '+receipt.stderr);
  }
  const seedBytes=await readFile(seedFile),seed=JSON.parse(seedBytes),old=seed.prompts.find(prompt=>prompt.command==='/review-owned');
  for(const scenario of scenarios){
    const directory=resolve(temporary,scenario.id);await mkdir(directory);await mkdir(resolve(directory,'scratch'));
    const library=resolve(directory,'library.json'),bodyFile=resolve(directory,'body-source.md'),dashFile=resolve(directory,'--body-source');
    await writeFile(library,seedBytes);await writeFile(bodyFile,'FILE-BODY\ntrailing\n');await writeFile(dashFile,'DASH-FILE-BODY\n');
    const before=await snapshot(directory),accessLog=resolve(temporary,scenario.id+'-access.jsonl'),editorLog=resolve(temporary,scenario.id+'-editor.jsonl');
    const env={
      ...process.env,PROMPTDECK_LIBRARY:library,PROMPTDECK_HOME:resolve(directory,'safe-home'),TMPDIR:resolve(directory,'scratch'),
      EDITOR:quote(process.execPath)+' '+quote(resolve(here,'editor.cjs')),VISUAL:quote(process.execPath)+' '+quote(resolve(here,'editor.cjs')),
      PD060_EDITOR_LOG:editorLog,PD060_ACCESS_LOG:accessLog,
      PD060_WATCHES:JSON.stringify({library,body:bodyFile,dash:dashFile,scratch:resolve(directory,'scratch'),home:resolve(directory,'safe-home')})
    };
    const args=[scenario.verb,scenario.verb==='edit'?'/review-owned':'/new-owned',...scenario.args.map(value=>value.replace('{bodyFile}',bodyFile)),'--library',library];
    const job=start(args,{cwd:directory,env,observed:true});
    let stdinRead=false,bytesSent=0,killedForRead=false,timedOut=false;
    const streamBody=Buffer.from(scenario.body??'');
    if(scenario.held){
      const deadline=Date.now()+4000;
      while(!job.exited()){
        const events=await lines(accessLog);
        if(events.some(event=>event.role==='stdin')){
          stdinRead=true;
          if(scenario.expect==='reject'){killedForRead=true;job.child.kill('SIGTERM');}
          else{bytesSent=streamBody.length;job.child.stdin.end(streamBody);}
          break;
        }
        if(Date.now()>deadline){timedOut=true;job.child.kill('SIGTERM');break;}
        await pause(10);
      }
    }else{
      const payload=Buffer.from(scenario.stdin??'');bytesSent=payload.length;job.child.stdin.end(payload);
    }
    const receipt=await job.completion,events=await lines(accessLog),editors=await lines(editorLog),after=await snapshot(directory);
    const final=JSON.parse(await readFile(library,'utf8')),target=final.prompts.find(prompt=>prompt.command===(scenario.verb==='edit'?'/review-owned':'/new-owned'));
    const currentContent=target?.versions.find(version=>version.id===target.defaultVersionId)?.content;
    const checks={noTimeout:!timedOut,inputFilesExact:isDeepStrictEqual(before['body-source.md'],after['body-source.md'])&&isDeepStrictEqual(before['--body-source'],after['--body-source'])};
    if(scenario.expect==='reject'||scenario.expect==='conflict'){
      checks.nonzero=receipt.status!==0;
      checks.actionable=scenario.expect==='conflict'?/either.*--content.*--file|--content.*--file.*both/i.test(receipt.stderr):/--content|--file/.test(receipt.stderr)&&/value|argument|required|missing|empty|=|--edit|either/i.test(receipt.stderr);
      checks.noSuccess=receipt.stdout===''&&!/Added |Updated /i.test(receipt.stderr);
      checks.exactNamespace=isDeepStrictEqual(before,after);
      checks.noEditor=editors.length===0;
      checks.noSourceRead=!events.some(event=>['stdin','body','dash'].includes(event.role));
      checks.privatePipeUntouched=!stdinRead&&bytesSent===0;
    }else if(scenario.expect==='noop'){
      checks.noopSuccess=receipt.status===0&&/No changes submitted/i.test(receipt.stderr);
      checks.exactNamespace=isDeepStrictEqual(before,after);
      checks.noEditor=editors.length===0;
      checks.noSourceRead=!events.some(event=>['stdin','body','dash'].includes(event.role));
    }else{
      checks.success=receipt.status===0&&receipt.signal===null;
      checks.exactStoredBody=target?.body===scenario.body&&currentContent===scenario.body;
      checks.correctReceipt=new RegExp(scenario.verb==='edit'?'Updated ':'Added ').test(receipt.stderr);
      checks.unrelatedExact=isDeepStrictEqual(seed.prompts.find(prompt=>prompt.command==='/other-owned'),final.prompts.find(prompt=>prompt.command==='/other-owned'));
      if(scenario.verb==='edit'){
        checks.metadataExact=['id','title','command','aliases','tags','description','variants','variables','createdAt'].every(key=>isDeepStrictEqual(old[key],target[key]));
        checks.versionBehavior=scenario.minor
          ?target.defaultVersionId===old.defaultVersionId&&target.versions.length===old.versions.length&&isDeepStrictEqual(target.versions[0],old.versions[0])
          :target.defaultVersionId==='v3'&&target.versions.length===3&&old.versions.every(version=>{const copy=target.versions.find(row=>row.id===version.id);return copy?.content===version.content&&copy?.createdAt===version.createdAt;});
      }else checks.newOnlyOnce=final.prompts.filter(prompt=>prompt.command==='/new-owned').length===1&&target.versions.length===1;
      checks.editorCount=editors.length===(scenario.editor?1:0);
      if(scenario.held)checks.privatePositive=stdinRead&&bytesSent===streamBody.length;
      if(scenario.stdin)checks.implicitInputRead=events.some(event=>event.role==='stdin')&&bytesSent===Buffer.byteLength(scenario.stdin);
    }
    results.push({id:scenario.id,scenario,args,receipt,events,editors,before,after,final,stdinRead,bytesSent,killedForRead,checks,pass:Object.values(checks).every(Boolean)});
  }
  report={evidenceType:'synthetic independent actual packaged CLI content source selection',revision,node:process.version,cliSha256:hash(await readFile(cli)),seedSha256:hash(seedBytes),scenariosSha256:hash(scenarioBytes),results,passed:results.filter(row=>row.pass).length,total:results.length};
}catch(error){report={revision,incomplete:true,error:String(error.stack||error),results};}
finally{
  for(const child of children){child.stdin.destroy();child.kill('SIGTERM');}await pause(50);
  await rm(temporary,{recursive:true,force:true});report.temporaryRemoved=true;report.childrenRemaining=children.size;
  report.scripts=Object.fromEntries(await Promise.all(['run.mjs','observe-fs.cjs','editor.cjs','scenarios.json'].map(async name=>[name,hash(await readFile(resolve(here,name)))])));
  const bytes=Buffer.from(JSON.stringify(report)),compressed=gzipSync(bytes),rawPath=output.replace(/\.json$/,'.raw.json.gz');await writeFile(rawPath,compressed);
  const summary={...report,results:report.results.map(({before,after,final,...row})=>({...row,beforeSha256:hash(JSON.stringify(before)),afterSha256:hash(JSON.stringify(after)),finalSha256:hash(JSON.stringify(final))})),raw:{path:rawPath.split('/').at(-1),decodedSha256:hash(bytes),compressedSha256:hash(compressed)}};
  await writeFile(output,JSON.stringify(summary,null,2)+'\n');
}
console.log(JSON.stringify({output,passed:report.passed,total:report.total,incomplete:report.incomplete,error:report.error}));
