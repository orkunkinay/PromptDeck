export function timingGate(runs, rules) {
  const ordinary = runs.filter(run => !run.trace).map(run => run.measurement?.inputToRowsMs);
  const traced = runs.filter(run => run.trace).map(run => run.measurement?.inputToRowsMs);
  if (ordinary.length !== 2 || traced.length !== 2 || [...ordinary, ...traced].some(value => !Number.isFinite(value) || value <= 0)) {
    return { pass: false, reason: "Two complete ordinary and traced observations are required", ordinary, traced };
  }
  const mean = (ordinary[0] + ordinary[1]) / 2;
  const referenceToleranceMs = Math.max(rules.referenceSpreadFloorMs, rules.referenceSpreadRelative * mean);
  const traceToleranceMs = Math.max(rules.traceDifferenceFloorMs, rules.traceDifferenceRelative * mean);
  const referenceRangeMs = Math.abs(ordinary[0] - ordinary[1]);
  const traceDifferences = traced.map(value => ({
    value, signedMs: value - mean, absoluteMs: Math.abs(value - mean), relative: value / mean - 1,
    exceedsRelative20Percent: Math.abs(value / mean - 1) > rules.traceDifferenceRelative,
    withinDeclaredTolerance: Math.abs(value - mean) <= traceToleranceMs
  }));
  return {
    pass: referenceRangeMs <= referenceToleranceMs && traceDifferences.every(value => value.withinDeclaredTolerance),
    ordinary, traced, ordinaryMeanMs: mean, referenceRangeMs, referenceRelativeRange: referenceRangeMs / mean,
    referenceExceedsRelative20Percent: referenceRangeMs / mean > rules.referenceSpreadRelative,
    referenceToleranceMs, traceToleranceMs, traceDifferences,
    interpretation: "Paired differences include trace overhead, run variability and order. The absolute floor can pass samples outside 20% relatively."
  };
}

function windowGate(window, rules) {
  if (!window?.conclusive || !(window.coveredMainThreadMs > 0) || !(window.markerWindowMs > 0)) {
    return { pass: false, reason: window?.reason || "Trace attribution unavailable" };
  }
  const totals = Object.values(window.selfMs);
  const sum = totals.reduce((total, value) => total + value, 0);
  const unknown = Object.values(window.unknownSelfMsByName).reduce((total, value) => total + value, 0);
  const arithmetic = totals.every(value => Number.isFinite(value) && value >= 0) &&
    Math.abs(sum - window.coveredMainThreadMs) < 0.000001 && Math.abs(unknown - window.selfMs.other) < 0.000001;
  const otherShare = window.selfMs.other / window.coveredMainThreadMs;
  const uncoveredShare = window.uncoveredWindowMs / window.markerWindowMs;
  const ranked = Object.entries(window.selfMs).sort((left, right) => right[1] - left[1]);
  return {
    pass: arithmetic && otherShare <= rules.maxOtherShareOfCoveredBusy && uncoveredShare >= 0 && uncoveredShare <= rules.maxUncoveredShareOfPrimaryWindow,
    arithmetic, otherShare, uncoveredShare, plurality: ranked[0][0], pluralityShare: ranked[0][1] / window.coveredMainThreadMs
  };
}

export function attributionGate(runs, rules) {
  const traces = runs.filter(run => run.trace);
  const windows = Object.fromEntries(["primary", "secondary", "combined"].map(name => [name,
    traces.map(run => ({ id: run.id, ...windowGate(run.attribution?.[name], rules) }))
  ]));
  const consistent = name => windows[name].length === 2 && windows[name].every(result => result.pass && result.pluralityShare >= rules.minimumConsistentPluralityShare) &&
    windows[name][0].plurality === windows[name][1].plurality;
  return {
    windows,
    primaryPhaseConsistent: consistent("primary"),
    combinedConsistent: consistent("combined"),
    wholeRevealCategory: consistent("combined") ? windows.combined[0].plurality : null,
    interpretation: "Primary is phase-specific. A whole-reveal hypothesis requires the combined window and separate stable timing/correctness gates."
  };
}
