export function remainingLaunchBudget({ now, caseDeadlineAt, overallDeadlineAt, maximumMs = 15000 }) {
  return Math.max(0, Math.min(maximumMs, caseDeadlineAt - now, overallDeadlineAt - now));
}

export async function registerAndCheckLaunch(context, record, deadlines, closeOwned) {
  context.on('close', () => { record.closeEvent = true; });
  record.launchReturnedAt = deadlines.now();
  const expired = deadlines.caseExpired() || deadlines.overallExpired() ||
    record.launchReturnedAt >= deadlines.caseDeadlineAt ||
    record.launchReturnedAt >= deadlines.overallDeadlineAt;
  if (expired) {
    record.expiredDuringLaunch = true;
    await closeOwned();
    throw new Error('Deadline expired during browser launch; owned context closed before setup');
  }
}
