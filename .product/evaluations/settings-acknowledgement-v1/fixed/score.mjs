import fs from'node:fs/promises';import{createHash}from'node:crypto';
const[mainFile,followFile,output]=process.argv.slice(2);if(!output)throw Error('MAIN_RAW FOLLOWUP_RAW NEW_SCORE_JSON');
const sha=b=>createHash('sha256').update(b).digest('hex');const mainBytes=await fs.readFile(mainFile),followBytes=await fs.readFile(followFile),main=JSON.parse(mainBytes),follow=JSON.parse(followBytes);
if(main.observerFailure||follow.observerFailure||main.cases.map(x=>x.mode).join(',')!=='lost,no-write,ordinary'||follow.cases.length!==1||follow.cases[0].mode!=='lost')throw Error('Fixed raw shape or observer execution differs');
const durable=s=>{const value=s.durable['promptdeck.settings'];return typeof value==='string'?JSON.parse(value):value;};
const cue=(s,t)=>s.ui.cues.includes(t+'summarize-chapter');
const guarded=s=>s.ui.guard.intact&&s.ui.guard.calls.length===0;
const settled=(s,t,theme='light')=>s.saved.trigger===t&&s.saved.theme===theme&&durable(s).trigger===t&&durable(s).theme===theme;
const cases=main.cases.map(c=>{const s=c.refreshed,unwritten=c.mode==='no-write',trigger=unwritten?';;':'!?';const entry=s.ui.receipts[0];const checks={
 initialConfirmed:settled(c.before,';;')&&c.before.ui.trigger===';;'&&cue(c.before,';;'),
 actualDurable:settled(s,trigger),visibleDraft:s.ui.trigger==='!?',confirmedCue:cue(s,trigger),
 alertReconciled:unwritten?s.ui.alerts.some(x=>/edit|retry|try again/i.test(x)):s.ui.alerts.length===0,
 noAutomaticWrite:s.ui.receipts.length===1,
 realReceipt:unwritten?entry.notDispatched===true:entry.realReply?.ok===true,
 responseBoundary:entry.delivered?.ok===(c.mode==='ordinary'),
 guardsAndErrors:guarded(s)&&guarded(c.before)&&c.errors.length===0
 };return{id:c.mode,checks,pass:Object.values(checks).every(Boolean)};});
const c=follow.cases[0],external=c.externalChanged,final=c.afterTheme;const checks={
 confirmedLostWrite:settled(c.refreshed,'!?')&&c.refreshed.ui.trigger==='!?'&&cue(c.refreshed,'!?')&&c.refreshed.ui.alerts.length===0,
 externalDurable:settled(external,'::'),externalDraftRetired:external.ui.trigger==='::',externalCue:cue(external,'::'),
 unrelatedSaveDurable:settled(final,'::','dark'),unrelatedSaveVisible:final.ui.trigger==='::'&&cue(final,'::'),
 noStaleAlert:external.ui.alerts.length===0&&final.ui.alerts.length===0,
 noAutomaticWrite:c.refreshed.ui.receipts.length===1&&external.ui.receipts.length===1&&final.ui.receipts.length===2,
 finalRequestKeepsExternal:final.ui.receipts[1]?.request.settings.trigger==='::'&&final.ui.receipts[1]?.request.settings.theme==='dark'&&final.ui.receipts[1]?.realReply.ok===true,
 guardsAndErrors:guarded(external)&&guarded(final)&&c.errors.length===0
};cases.push({id:'external-trigger-theme-only',checks,pass:Object.values(checks).every(Boolean)});
const all=cases.flatMap(c=>Object.values(c.checks));const report={kind:'frozen-synthetic-real-settings-acknowledgement-score',mainRevision:main.revision,followupRevision:follow.revision,optionsSha256:main.optionsSha256,rawHashes:{main:sha(mainBytes),followup:sha(followBytes)},cases,passed:cases.filter(c=>c.pass).length,total:cases.length,checksPassed:all.filter(Boolean).length,checksTotal:all.length};await fs.writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({passed:report.passed,total:report.total,checks:report.checksPassed+'/'+report.checksTotal}));
