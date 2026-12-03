// O77/O79 timing definitions remain in the untouched original module.
import { isDeepStrictEqual as equal } from 'node:util';
import { createHash } from 'node:crypto';
import { installProbe, summarize, operationGaps, idleGate } from '../manager-task-starvation-v1/observer.mjs';
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export async function collectTiming(page, protocol, record, save) {
  // Adapt the unchanged observer's guard name to the already verified O99 denial object.
  await page.evaluate(() => { window.__pd062Guard = window.observerGuard; });
  await installProbe(page, { ...protocol, size: record.size });
  let timer;
  try {
    const pre = await page.evaluate(() => __taskGap.collectIdle('pre'));
    record.preIdle = { ...pre, ...summarize(pre.timestamps) };
    await save();
    if (!idleGate(record.preIdle, protocol.idle)) throw Error('Original pre-idle gate failed; stop before measured query');
    await page.evaluate(() => __taskGap.prepare());
    const marks = await Promise.race([(async () => {
      await page.getByLabel('Search prompts', { exact: true }).fill(protocol.broadQuery);
      return page.evaluate(() => __taskGap.done);
    })(), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Original 3-second reveal bound reached')), protocol.caps.operationMs); })]);
    clearTimeout(timer); record.marks = marks; await save();
    const post = await page.evaluate(() => __taskGap.collectIdle('post'));
    record.postIdle = { ...post, ...summarize(post.timestamps) };
    // Stop interval BEFORE any full row enumeration, digest, editor or native data work.
    record.observed = await page.evaluate(() => {
      clearInterval(__taskGap.interval);
      const owner = document.querySelector('.pd-sidebar-prompts > .space-y-1');
      return { ticks: __taskGap.ticks, visibility: document.visibilityState,
        visibilityChanges: __taskGap.visibilityChanges, query: document.querySelector('[aria-label="Search prompts"]').value,
        commands: [...owner.children].map(node => node.innerText.split('\n').at(-1)), rowCount: owner.childElementCount,
        guard: { intact: __pd062Guard.intact(), calls: [...__pd062Guard.calls] }, error: __taskGap.error };
    });
    const intervals = operationGaps(record.observed.ticks, marks.input.at, marks.rowsReady);
    record.operation = { ...marks, inputToRowsReadyMs: marks.rowsReady - marks.input.at,
      rowsToTwoRafMs: marks.twoRaf - marks.rowsReady, intervals,
      maxGapMs: intervals.length ? Math.max(...intervals.map(interval => interval.ms)) : null };
    record.actualCommandsSha256 = digest(record.observed.commands);
  } finally {
    clearTimeout(timer);
    // Preserve first partial timing evidence on any fault; never leave a timer running during fault capture.
    if (!page.isClosed()) {
      try { record.timerStopped = await page.evaluate(() => {
        if (!window.__taskGap) return false;
        clearInterval(__taskGap.interval); return true;
      }); } catch { record.timerStopped = false; }
    }
  }
}
export function timingChecks(record, protocol, target) {
  const observed = record.observed, operation = record.operation;
  const expectedCommands = record.expectedCommands;
  return {
    exactBroadRowsAndOrder: observed?.rowCount === record.size && equal(observed.commands, expectedCommands),
    exactBroadQuery: observed?.query === protocol.broadQuery,
    trustedBroadInput: operation?.input?.trusted === true && operation.input.value === protocol.broadQuery &&
      operation.input.start === protocol.broadQuery.length && operation.input.end === protocol.broadQuery.length,
    originalPreIdle: record.preIdle && idleGate(record.preIdle, protocol.idle),
    originalPostIdle: record.postIdle && idleGate(record.postIdle, protocol.idle),
    foreground: observed?.visibility === 'visible' && observed.visibilityChanges.every(change => change.state === 'visible'),
    operationSample: operation?.intervals?.length > 0 && observed.ticks.some(tick => tick > operation.rowsReady),
    finiteBoundary: Number.isFinite(operation?.inputToRowsReadyMs) && operation.inputToRowsReadyMs >= 0 && operation.rowsToTwoRafMs >= 0,
    originalGuardAndNoProbeError: observed?.guard?.intact === true && observed.guard.calls.length === 0 && !observed.error && record.timerStopped === true,
    selectedRetained: record.selectedAfter?.title === target.title && record.selectedAfter.command === target.command.slice(1) && record.selectedAfter.body === target.versions[0].content && equal(record.selectedAfter.selectedCommands, [target.command]),
    completeRecordRetained: equal(record.completeFinalRecord, target),
    noSavedMutationThroughTiming: record.final && record.before && ['publicOrderedSha256', 'publicOwnShapeSha256', 'nativeOrderedSha256', 'nativeOwnShapeSha256', 'commandTokensSha256', 'nativeMetaSha256', 'nativeVersion', 'settingsSha256', 'storageSha256'].every(key => record.final[key] === record.before[key])
  };
}
