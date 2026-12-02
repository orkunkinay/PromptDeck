import {readFile,writeFile,mkdtemp,rm,copyFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url)),parent=resolve(here,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const [source,revision,sha,output]=process.argv.slice(2);if(!output)throw Error('SOURCE REVISION CONTENT_SHA OUTPUT required');
const bytes=await readFile(resolve(parent,'run.mjs')),baseline=JSON.parse(await readFile(resolve(parent,'baseline.json'),'utf8'));if(hash(bytes)!==baseline.observers['run.mjs'])throw Error('Original frozen observer changed');
const probe=await readFile(resolve(here,'probe.js'),'utf8');let transformed=bytes.toString();
const replaceOnce=(before,after)=>{if(transformed.split(before).length!==2)throw Error('Observer anchor not unique');transformed=transformed.replace(before,after);};
replaceOnce('page.setDefaultTimeout(5000);','page.setDefaultTimeout(5000);await page.setViewportSize({width:375,height:640});');
replaceOnce('entry.afterAction=await page.evaluate(()=>window.snapshot());','entry.afterAction=await page.evaluate(()=>window.snapshot());entry.feedbackGeometry=await page.evaluate('+probe+');');
const root=await mkdtemp(resolve(tmpdir(),'pd070-geometry-observer-'));let result;
try{
 await writeFile(resolve(root,'run.mjs'),transformed);await writeFile(resolve(root,'scenarios.json'),JSON.stringify([JSON.parse(await readFile(resolve(parent,'scenarios.json'),'utf8'))[0]],null,2)+'\n');await copyFile(resolve(parent,'boundary-prefix.js'),resolve(root,'boundary-prefix.js'));
 const run=await new Promise((done,reject)=>{const child=spawn(process.execPath,[resolve(root,'run.mjs'),source,revision,sha,output],{stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);child.on('error',reject);child.on('exit',(code,signal)=>done({code,signal,stdout,stderr}));});
 result=JSON.parse(await readFile(output,'utf8'));result.geometryObserver={parentSha256:hash(bytes),executedObserverSha256:hash(transformed),probeSha256:hash(probe),wrapperSha256:hash(await readFile(fileURLToPath(import.meta.url))),child:run};
}finally{await rm(root,{recursive:true,force:true});if(result){result.geometryObserver.temporaryObserverRemoved=true;await writeFile(output,JSON.stringify(result,null,2)+'\n');}}
console.log(JSON.stringify({passed:result?.passed,total:result?.total,error:result?.error,geometry:result?.results[0]?.feedbackGeometry}));
