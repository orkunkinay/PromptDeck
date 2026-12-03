import {isDeepStrictEqual as equal} from 'node:util';
export const safetyKey='promptdeck:last-pre-import-backup';
const writes=state=>state.ui.receipts.filter(r=>!['PROMPTS_LIST','SETTINGS_GET'].includes(r.message.type));
const clickCount=(state,label)=>state.ui.gestures.filter(e=>e.type==='click'&&e.trusted&&e.label.trim()===label).length;
export function simulationProven(trace,settings,transientMessage="The message port closed before a response was received."){
  const attempt=trace?.attempts?.[0],injected=trace?.injections?.[0];
  return Boolean(!trace?.fault&&trace?.calibration?.getterReads===1&&trace.calibration.descriptorRestored&&
    trace.attempts.length>=1&&trace.nativeForwards===1&&equal(attempt.message,{type:'SETTINGS_SAVE',settings})&&
    attempt.nativeLastError===null&&equal(attempt.nativeReply,{ok:true,data:settings})&&
    equal(attempt.storageAfterNativeAck?.['promptdeck.settings'],settings)&&
    attempt.nativeAcknowledgedAt<=attempt.durableReadAt&&attempt.durableReadAt<=injected?.injectedAt&&
    trace.injections.length===1&&injected.kind==='transient-lastError-after-native-success'&&
    injected.message===transientMessage&&/message port closed/i.test(injected.message)&&injected.responseWasUndefined===true&&injected.getterReads===1&&injected.descriptorRestored&&
    injected.callbackReturnedAt>=injected.injectedAt);
}
function visibleError(notice){
  return notice.visible===true&&notice.textRects?.length>0&&notice.clipping?.length>0&&notice.clipping[0].clipX===true&&notice.clipping[0].clipY===true&&notice.textRects.every(rect=>notice.clipping.every(clip=>
    (!clip.clipX||(rect.left>=clip.left-1&&rect.right<=clip.right+1))&&
    (!clip.clipY||(rect.top>=clip.top-1&&rect.bottom<=clip.bottom+1))));
}
export function assess(record,protocol,backup,earlier){
 const {before,confirmedPreview,afterLoss,readback,reloaded,transport,transportAfterRead}=record;
 const unchanged=state=>equal(state.raw,before.raw)&&equal(state.prompts,before.prompts)&&state.storage[safetyKey]===earlier&&equal(state.ui.editor,before.ui.editor);
 const expectedSave={message:{type:'SETTINGS_SAVE',settings:backup.data.settings},reply:{ok:true,data:backup.data.settings}};
 const checks={
  reviewedTarget:before.prompts.length>0&&before.settings.trigger===protocol.currentTrigger&&before.storage[safetyKey]===earlier&&confirmedPreview.ui.dialog?.filename===protocol.fixture&&confirmedPreview.ui.dialog.prompts===0&&confirmedPreview.ui.dialog.settings==='Included'&&confirmedPreview.ui.dialog.restoreButtons===1&&writes(confirmedPreview).length===0,
  originalFile:record.fileReads.length===2&&record.fileReads.every(read=>read.text===record.fixtureText&&read.bytes===432&&read.name===protocol.fixture),
  actualConsent:clickCount(afterLoss,'Restore settings')===1&&transport.attempts[0].attemptedAt>=record.restoreStartedAt,
  provedSimulation:simulationProven(transport,backup.data.settings,protocol.transientMessage)&&transport.attempts[0].storageAfterNativeAck[safetyKey]===earlier,
  exactlyOneAttempt:transport.attempts.length===1&&transport.nativeForwards===1&&transport.blockedRepeats.length===0,
  nativeReceiptSeparate:equal(writes(afterLoss),[expectedSave]),
  unchangedPromptsAndSafety:[afterLoss,readback,reloaded].every(unchanged),
  durableCommit:equal(afterLoss.settings,backup.data.settings)&&equal(readback.settings,backup.data.settings)&&equal(reloaded.settings,backup.data.settings),
  truthfulUnconfirmed:afterLoss.ui.lossNotices.some(notice=>visibleError(notice)&&/could not be confirmed|unconfirmed|not confirmed/i.test(notice.text)&&/reload|check|review/i.test(notice.text)),
  settledReview:!afterLoss.ui.dialog||Boolean(afterLoss.ui.dialog.restoreEnabled&&!afterLoss.ui.dialog.busy),
  boundedRetryWindow:record.retryObservedUntil-record.injectedObservedAt>=protocol.retryWindowMs,
  deliberateReadNoResend:transportAfterRead.attempts.length===1&&transportAfterRead.blockedRepeats.length===0&&transportAfterRead.nativeForwards===1&&equal(transportAfterRead.injections,transport.injections),
  deliberateReload:reloaded.ui.documentId!==afterLoss.ui.documentId&&reloaded.ui.trigger===protocol.restoredTrigger&&writes(reloaded).length===0,
  guarded:record.states.every(s=>s.ui.guard.intact&&!s.ui.guard.calls.length&&s.peerGuard.intact&&!s.peerGuard.calls.length)&&record.errors.length===0&&record.unexpectedDialogs.length===0&&record.blockedRequests.length===0
 };
 return {checks,passed:Object.values(checks).every(Boolean)};
}
export function finalize(record){return Boolean(record.assessment?.passed&&!record.failure&&!record.cleanupError&&!record.expired&&record.closed&&record.closeEvent&&record.profileRemoved&&record.finalizedAt<record.deadlineAt);}
