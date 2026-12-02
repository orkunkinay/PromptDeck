import {spawnSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {prompts,cases} from './fixture.mjs';
const [source,revision,output]=process.argv.slice(2);
const directory=await mkdtemp(resolve(tmpdir(),'pd044-cli-'));
try {
 const library=resolve(directory,'library.json');
 await writeFile(library,JSON.stringify({kind:'promptdeck.library',schemaVersion:1,prompts}));
 const results=cases.filter(item=>!item.cancel).map(spec=>{
  const args=[resolve(source,'bin/promptdeck.mjs'),'print','/o44-'+spec.id,'--exact','--strict',
   ...spec.names.flatMap((name,index)=>['--var',name+'='+spec.values[index]])];
  const result=spawnSync(process.execPath,args,{encoding:'utf8',env:{...process.env,PROMPTDECK_LIBRARY:library}});
  const expected=spec.values.join('|');
  return {id:spec.id,args:args.slice(1),status:result.status,stdout:result.stdout,stderr:result.stderr,expected,pass:result.status===0&&result.stdout===expected};
 });
 const report={evidenceType:'synthetic-packaged-CLI-variable-parity',source,revision,passed:results.filter(item=>item.pass).length,total:results.length,results};
 await writeFile(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({passed:report.passed,total:report.total}));
}finally{await rm(directory,{recursive:true,force:true});}
