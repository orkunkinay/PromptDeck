import {assess as originalAssess,finalize,safetyKey} from '../pre-preview-backup-feedback-v1/gates.mjs';
import {noticeVisible} from '../settings-only-backup-restore-v1/transport/visibility.mjs';
export {finalize,safetyKey};
export function assess(record,protocol) {
  const original=originalAssess(record,protocol);
  if (!original.complete) return original;
  const notices=record.afterChoice.ui.notices.filter(notice=>notice.text===protocol.expectedNotices[record.id]);
  const notice=notices[0];
  const viewport=protocol.viewports[record.id];
  const checks={
    ...original.checks,
    exactVisibleAlert:notices.length===1 && notice.role==='alert' && noticeVisible(notice),
    exactExposedAlert:notices.length===1 && Number.isInteger(notice.backendDOMNodeId) &&
      notice.ax.length===1 && notice.ax[0].backendDOMNodeId===notice.backendDOMNodeId && notice.ax[0].ignored===false && notice.ax[0].role==='alert',
    noContraryPreview:record.afterChoice.ui.dialog===null,
    priorSuccessActive:record.id!=='desktop' || Boolean(record.choices[0].successBeforeSetFiles &&
      noticeVisible(record.choices[0].successBeforeSetFiles)),
    priorSuccessCleared:record.afterChoice.ui.notices.every(item=>item.text!=='Backup exported'),
    actualScreenshot:Boolean(record.screenshot?.sha256?.match(/^[a-f0-9]{64}$/) &&
      record.screenshot.width===viewport.width && record.screenshot.height===viewport.height)
  };
  return {...original,checks,passed:Object.values(checks).every(Boolean)};
}
