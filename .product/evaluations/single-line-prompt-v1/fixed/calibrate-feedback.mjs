import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';
const here=path.dirname(fileURLToPath(import.meta.url)),hash=x=>createHash('sha256').update(x).digest('hex');
const old=text=>/single.line|multi.line|line breaks|multiple lines/i.test(text);
const corrected=text=>/single.line|multi.?line|line breaks|multiple lines/i.test(text);
const feedback=(after,match)=>!!after.paletteVisible&&match(after.paletteText||'')&&/copy|textarea|multi.line field/i.test(after.paletteText||'')&&!/Couldn't copy/.test(after.paletteText||'');
const report={evidenceType:'static calibration on exact immutable captured v2 snapshots, no product/browser execution; v2 scores unmodified',scriptSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url))),cases:[]};
for(const file of ['baseline-first-v2.json','candidate-first-v2.json']){const bytes=fs.readFileSync(path.join(here,file)),data=JSON.parse(bytes);report.cases.push({file,sha256:hash(bytes),revision:data.revision,originalScore:{passed:data.passed,total:data.total,assertions:data.assertions},feedback:data.results.filter(r=>r.mode==='blocked').map(r=>{const oldValue=feedback(r.after,old),newValue=feedback(r.after,corrected);if(oldValue!==r.checks.feedback)throw Error('Old matcher does not reproduce captured result');return {id:r.id,visible:r.after.paletteVisible,text:r.after.paletteText,old:oldValue,corrected:newValue};})});}
const examples=['Use a multiline editor','Use a multi-line editor','Use a multi line editor','This has line breaks','multiple lines','single-line'];report.matcherExamples=examples.map(text=>({text,old:old(text),corrected:corrected(text)}));
console.log(JSON.stringify(report,null,2));
