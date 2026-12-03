import {isDeepStrictEqual as equal} from 'node:util';
import {noticeVisible} from '../settings-only-backup-restore-v1/transport/visibility.mjs';
export const safetyKey='promptdeck:last-pre-import-backup';
const readTypes=['PROMPTS_LIST','SETTINGS_GET'];
const writes=state=>state.ui.receipts.filter(receipt=>!readTypes.includes(receipt.message.type));
const durable=state=>({prompts:state.prompts,settings:state.settings,raw:state.raw,storage:state.storage});
export function assess(record,protocol){
  const {before,beforeChoice,afterChoice,after}=record;
  if(!before||!beforeChoice||!afterChoice||!after) return {passed:false,complete:false};
  const choice=record.choices[0],read=record.fileReads[0];
  const notices=afterChoice.ui.notices.filter(notice=>notice.text===record.expectedNotice);
  const preview=afterChoice.ui.dialog;
  const checks={
    emptyDurable:before.prompts.length===0&&before.raw.prompts.length===0&&
      before.raw.meta.some(entry=>entry.key==='seeded'&&entry.value===true)&&
      record.preDelete.ui.documentId!==before.ui.documentId,
    recoverySeeded:before.storage[safetyKey]===record.earlierRecoveryText,
    exactDeletion:record.deletion?.handled===true&&record.deletion.message===protocol.deleteQuestion&&
      record.deleteWrites.length===1&&record.deleteWrites[0].message.type==='PROMPTS_REPLACE_ALL'&&
      equal(record.deleteWrites[0].message.prompts,[])&&
      equal(record.deleteWrites[0].message.expectedPrompts,record.preDelete.prompts)&&record.deleteWrites[0].reply?.ok===true,
    actualChooser:record.choices.length===1&&choice.input.tag==='INPUT'&&choice.input.type==='file'&&
      choice.input.accept==='application/json'&&!choice.multiple&&!choice.input.multiple&&
      choice.input.connected&&choice.input.sameInput&&choice.input.ownerDocumentMatches&&choice.input.ownerFrameIsMain&&
      choice.input.ownerUrl===record.managerUrl&&equal(choice.mainBefore,choice.mainAfterChooser)&&
      equal(choice.mainBefore,choice.mainAfterRead)&&choice.mainBefore.url===record.managerUrl,
    actualRead:record.fileReads.length===1&&read.text===record.selectedText&&read.completedAt>=read.startedAt&&
      read.name===record.id+'.json'&&read.bytes===Buffer.byteLength(record.selectedText),
    settledOutcome:preview ? preview.filename===record.id+'.json' : notices.length===1,
    trustedImport:afterChoice.ui.gestures.some(gesture=>gesture.type==='click'&&gesture.trusted&&gesture.label.trim()==='Import backup'),
    unchanged: [beforeChoice,afterChoice,after].every(state=>equal(durable(before),durable(state))),
    noWrites:[beforeChoice,afterChoice,after].every(state=>writes(state).length===0),
    guarded:record.states.every(state=>state.ui.guard.intact&&state.ui.guard.calls.length===0&&
      state.peerGuard.intact&&state.peerGuard.calls.length===0)&&!record.errors.length&&
      !record.unexpectedDialogs.length&&!record.blockedRequests.length,
    desktopExport:record.id!=='desktop'||Boolean(record.export&&!record.export.failure&&
      JSON.parse(record.export.text).data.prompts.length===0&&
      record.priorSuccess.ui.notices.some(notice=>notice.text==='Backup exported'&&noticeVisible(notice)))
  };
  return {
    passed:Object.values(checks).every(Boolean),complete:true,checks,
    outcome:preview?'contrary-preview':notices.length===1?'fresh-known-refusal':'incomplete',
    refusalVisible:notices.length===1&&noticeVisible(notices[0]),
    refusalRole:notices[0]?.role??null,
    refusalAX:notices[0]?.ax??[],
    previousSuccessActiveAtSelection:Boolean(record.choices[0]?.successBeforeSetFiles&&noticeVisible(record.choices[0].successBeforeSetFiles)),
    earlierSuccessStillVisible:afterChoice.ui.notices.some(notice=>notice.text==='Backup exported'&&noticeVisible(notice))
  };
}
export function finalize(record){
  return Boolean(record.assessment?.passed&&!record.failure&&!record.cleanupError&&!record.expired&&
    record.closed&&record.closeEvent&&record.profileRemoved&&record.finalizedAt<record.deadlineAt);
}
