import fs from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
const [input,output]=process.argv.slice(2);if(!output)throw Error('Usage: node score.mjs RAW_JSON NEW_SCORE_JSON');
const bytes=await fs.readFile(input),raw=JSON.parse(bytes);
const shape=['ordinary','pending-password','pending-otp'];
if(!isDeepStrictEqual(raw.results.map(r=>r.kind),shape))throw Error('Frozen three-case shape differs');
const usage=state=>state.messages.filter(m=>m.type==='PROMPTS_RECORD_USAGE').length;
const results=raw.results.map(r=>{
 const protectedCase=r.kind!=='ordinary';
 const checks={
  readyEligible:r.before.paletteVisible&&r.before.title==='Safe synthetic fixture'&&r.pending.value==='PRE ;;safe POST'&&r.pending.type==='text'&&r.pending.autocomplete==='',
  exactlyOneOwnedTransport:isDeepStrictEqual(r.pending.clipboardCalls,['write'])&&isDeepStrictEqual(r.after.clipboardCalls,['write']),
  guardPreflight:r.preflight.identity&&r.preflight.denied===4&&r.preflight.copy===false,
  classification:protectedCase?(r.kind==='pending-password'?r.after.type==='password':r.after.autocomplete==='one-time-code'):r.after.type==='text'&&r.after.autocomplete==='',
  postValueReads:protectedCase?r.after.postReads===0:r.after.postReads>0,
  postWritesAndEvents:protectedCase?r.after.setterWrites.length===0&&r.after.events.length===0:r.after.setterWrites.length===1&&isDeepStrictEqual(r.after.events.map(e=>e.event),['beforeinput','input','change']),
  exactHostOutcome:protectedCase?r.after.value===r.pending.value&&isDeepStrictEqual(r.after.selection,r.pending.selection)&&r.after.focus===r.pending.focus:r.after.value==='PRE  POST'&&r.after.focus===r.pending.focus,
  usage:usage(r.pending)===0&&usage(r.after)===(protectedCase?0:1),
  noPageErrors:r.errors.length===0
 };
 return {kind:r.kind,checks,pass:Object.values(checks).every(Boolean)};
});
const report={kind:'frozen-synthetic-pending-copy-score',revision:raw.revision,contentSha256:raw.contentSha256,rawSha256:createHash('sha256').update(bytes).digest('hex'),completedAuthorizedTransportAccepted:true,results,passed:results.filter(r=>r.pass).length,total:results.length};
await fs.writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({passed:report.passed,total:report.total}));
