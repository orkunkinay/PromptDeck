// Offline assessment only; no application subprocesses.
import fs from 'node:fs/promises';
import { classify, exactMinor, exact } from '../../cli-edit-complete-target-discovery-v1/gates.mjs';
import { comparable, fixedChecks } from './gates.mjs';
const [input,output]=process.argv.slice(2);
if(!input||!output) throw Error('EXACT_RAW_JSON NEW_ASSESSMENT_JSON required');
const bytes=await fs.readFile(input), raw=JSON.parse(bytes);
const fixed=JSON.parse(await fs.readFile(new URL('./protocol.json',import.meta.url)));
const protocol=JSON.parse(await fs.readFile(new URL(fixed.baselineProtocolPath,import.meta.url)));
const identities=JSON.stringify(raw.cases.map(record=>record.id))===JSON.stringify(protocol.cases.map(scenario=>scenario.id));
const resource={withinRawCap:bytes.length<=protocol.limits.rawBytes,ownedRootRemoved:raw.cleanup?.rootAbsent===true,directChildrenReaped:raw.cleanup?.allDirectChildrenReaped===true,deadline:raw.observationDeadlineMet===true&&raw.cleanup?.deadlineMet===true};
const observed=raw.cases.map(record=>{
  const scenario=protocol.cases.find(item=>item.id===record.id);
  const candidateChecks=scenario?fixedChecks(record,scenario,protocol.marker):{};
  return {candidateChecks,id:record.id,observation:comparable(record)&&scenario?classify(record,scenario,protocol.marker):(record.observation??'incomplete'),storedScope:record.scope,
    literalOwnerUnchanged:scenario?.literalId&&Array.isArray(record.before?.data?.prompts)&&Array.isArray(record.after?.data?.prompts)&&record.before.data.prompts.some(prompt=>prompt.id===scenario.literalId)&&record.after.data.prompts.some(prompt=>prompt.id===scenario.literalId)
      ?exact(record.before.data.prompts.find(prompt=>prompt.id===scenario.literalId),record.after.data.prompts.find(prompt=>prompt.id===scenario.literalId)):null,
    complete:Object.keys(candidateChecks).length>0&&Object.values(candidateChecks).every(value=>value===true)&&record.complete===true&&Object.keys(record.checks??{}).length>0&&Object.values(record.checks).every(value=>value===true)};
});
const normal=raw.cases.find(record=>record.id==='ordinary-whole-target-control');
const positive=comparable(normal)&&normal.edit?.status===0&&exactMinor(normal.before.data,normal.after.data,'incident-owner',protocol.marker);
const admitted=identities&&observed.every(record=>record.complete)&&Object.values(resource).every(value=>value===true)&&positive&&raw.outcome==='observed';
const expectedOutcomes=identities&&observed.every((record,index)=>record.observation===fixed.expected[index]);
await fs.writeFile(output,JSON.stringify({kind:raw.kind,resource,exactFiveLaneOrder:identities,ordinaryMinorPositive:positive,exactExpectedOutcomes:expectedOutcomes,outcome:admitted&&expectedOutcomes?'fixed-candidate-pass':'partial-or-failed-comparison',
  hypothesis:admitted&&expectedOutcomes?'exact-complete-edit-ownership-supported':'open',observed,
  scope:'Synthetic direct --content --minor CLI only; no interactive editor, adoption or user-incidence claim'},null,2)+'\n',{flag:'wx',mode:0o600});
