import { isDeepStrictEqual as equal } from 'node:util';
export function setupChecks(record, expected, target, missingQuery) {
  const before = record.before, after = record.after;
  const selected = record.selected, empty = record.zeroQuery;
  return {
    actualAutomaticSelectionCaptured: typeof record.automatic?.title === 'string' && typeof record.automatic.command === 'string' && typeof record.automatic.body === 'string',
    actualGuardedSeed: record.seed?.ok === true && record.seed?.count === record.size && record.seed?.requestCount === 1 && record.seed?.receiptCount === 1,
    exactPublicRecords: before?.count === record.size && before.publicOwnShapeSha256 === expected.publicOwnShapeSha256,
    exactNativeRecordsAndEveryIndex: before?.nativeCount === record.size && before.nativeOwnShapeSha256 === expected.nativeOwnShapeSha256 && before.commandTokensSha256 === expected.commandTokensSha256,
    exactNativeMeta: before?.nativeMetaSha256 === expected.nativeMetaSha256 && Number.isInteger(before?.nativeVersion) && before.nativeVersion >= 1 && equal([...(before?.nativeStores ?? [])].sort(), ['meta', 'prompts']),
    exactSelectedRecord: equal(record.completeSelectedRecord, target),
    exactDeliveredEditor: selected?.title === target.title && selected.command === target.command.slice(1) && selected.body === target.versions[0].content && equal(selected.selectedCommands, [target.command]),
    trustedDeliberateRow: (selected?.gestures ?? []).some(event => event.type === 'click' && event.trusted && event.label?.includes(target.title)),
    trustedZeroMatch: empty?.query === missingQuery && empty.rowCount === 0 && empty.noMatchVisible === true &&
      (empty.gestures ?? []).some(event => event.type === 'input' && event.trusted && event.label === 'Search prompts'),
    editorIdentityAfterZeroMatch: empty?.title === selected?.title && empty?.command === selected?.command && empty?.bodySha256 === selected?.bodySha256,
    noSavedMutation: before && after && ['publicOrderedSha256', 'publicOwnShapeSha256', 'nativeOrderedSha256', 'nativeOwnShapeSha256', 'commandTokensSha256', 'nativeMetaSha256', 'nativeVersion', 'settingsSha256', 'storageSha256'].every(key => after[key] === before[key]),
    guardedAndErrorFree: [record.automatic, selected, empty].every(state => state?.guard?.intact === true && state.guard.calls.length === 0) && record.errors?.length === 0 && record.blockedRequests?.length === 0 && record.dialogs?.length === 0,
    noUnexpectedMutations: (record.receipts ?? []).every(receipt => ['PROMPTS_LIST', 'SETTINGS_GET'].includes(receipt.type)),
    closedOwnedContext: record.contextAssigned === true && record.closeEvent === true && record.closed === true && record.profileRemoved === true && !record.caseExpired && !record.overallExpired
  };
}
