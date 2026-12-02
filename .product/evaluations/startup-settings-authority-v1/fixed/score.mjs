import fs from'node:fs/promises';import{isDeepStrictEqual as equal}from'node:util';import{createHash}from'node:crypto';
const[input,output]=process.argv.slice(2);if(!output)throw Error('RAW_JSON NEW_SCORE_JSON');const bytes=await fs.readFile(input),raw=JSON.parse(bytes);if(raw.observerFailure||raw.cases.map(c=>c.mode).join(',')!=='held,ordinary,held-settings')throw Error('Fixed scenario shape/observer error');
const writes=s=>s.ui.receipts.filter(r=>r.message.type==='SETTINGS_SAVE');
const durable=s=>{const v=s.durable['promptdeck.settings'];return typeof v==='string'?JSON.parse(v):v;};
const safe=s=>s.ui.guard.intact&&s.ui.guard.calls.length===0;
const cases=raw.cases.map(c=>{const ready=c.readyForEdit,final=c.afterRelease,expected={...c.expected,theme:'dark'},last=writes(c.afterSave).at(-1);const held=c.before.ui.receipts.find(r=>r.held);const checks={
 genuineSeed:equal(c.before.saved,c.expected)&&equal(durable(c.before),c.expected),
 controlledReply:c.mode==='ordinary'?!held:held?.actualReply.ok===true&&!held.delivered,
 settingsKnownBeforeDeliberateEdit:ready.ui.trigger===c.expected.trigger&&ready.ui.selects.some(s=>s.value===c.expected.insertionMode),
 actualThemeSave:last?.delivered===true&&last.actualReply?.ok===true&&equal(last.message.settings,expected),
 exactDurable:equal(c.afterSave.saved,expected)&&equal(durable(c.afterSave),expected)&&equal(final.saved,expected)&&equal(durable(final),expected),
 exactVisible:final.ui.trigger===c.expected.trigger&&final.ui.selects.some(s=>s.value==='dark')&&final.ui.selects.some(s=>s.value===c.expected.insertionMode),
 writeOwnership:c.mode==='held-settings'?writes(c.beforeConfirmation).length===0&&writes(final).length===c.savesBeforeEdit+1&&c.savesBeforeEdit<=(c.actionable?1:0):writes(final).length===1,
 heldReleased:c.mode==='ordinary'||final.ui.receipts.some(r=>r.held&&r.released&&r.delivered),
 guardsAndErrors:safe(c.before)&&safe(final)&&c.errors.length===0
};if(c.mode==='held-settings')checks.unknownSettingsNoWrite=writes(c.beforeConfirmation).length===0&&c.beforeConfirmation.ui.receipts.some(r=>r.held&&r.message.type==='SETTINGS_GET'&&!r.delivered);return{mode:c.mode,checks,pass:Object.values(checks).every(Boolean)};});
const all=cases.flatMap(c=>Object.values(c.checks));const report={kind:'frozen-synthetic-startup-settings-authority-score',revision:raw.revision,optionsSha256:raw.optionsSha256,rawSha256:createHash('sha256').update(bytes).digest('hex'),cases,passed:cases.filter(c=>c.pass).length,total:cases.length,checksPassed:all.filter(Boolean).length,checksTotal:all.length};await fs.writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({passed:report.passed,total:report.total,checks:report.checksPassed+'/'+report.checksTotal}));
