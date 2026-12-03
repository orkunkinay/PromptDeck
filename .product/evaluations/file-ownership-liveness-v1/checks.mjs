export function genuineReentry(trace, own, peer) {
  const probe = trace.probes[0];
  const reentry = trace.reentries[0];
  return trace.faults.length === 0 && trace.probes.length === 1 && trace.reentries.length === 1 &&
    probe.ownPid === own.pid && probe.pid === peer.pid && probe.signal === 0 && probe.result === true &&
    reentry.ownPid === own.pid && reentry.pid === peer.pid && reentry.signal === 0 && reentry.result === true &&
    reentry.ownClaim === own.claim && reentry.peerClaim === peer.claim && reentry.parentReleaseSeen === true &&
    trace.cleanup.length === 1 && trace.cleanup[0].claim === own.claim &&
    trace.cleanup[0].removed === true && trace.cleanup[0].afterReentry === true;
}

export function boundedReport(report, captureBytes, maximumBytes) {
  let value = report;
  let bytes = Buffer.from(JSON.stringify(value, null, 2) + '\n');
  if (captureBytes > maximumBytes || bytes.length > maximumBytes) {
    value = { revision: report.revision, passed: false, error: 'Stopped at 1 MiB capture cap',
      rawBytes: bytes.length, childrenSettled: report.childrenSettled,
      ownedRootRemoved: report.ownedRootRemoved };
    bytes = Buffer.from(JSON.stringify(value) + '\n');
  }
  return { value, bytes };
}
