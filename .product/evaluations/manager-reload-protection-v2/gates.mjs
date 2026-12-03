import { boundaryChecks } from './boundary-gates.mjs';
export function eventAuthority(record) {
  const expected = record.kind === 'calibration' ? [['calibration-dismiss','dismiss'],['reload','accept']] :
    record.kind === 'dirty' ? [['reload','dismiss'],['reload-accept','accept']] :
    ['clean','explicit-save'].includes(record.kind) ? [['reload','none']] : [];
  return expected.length > 0 && record.reloadActions?.length === expected.length && expected.every(([phase, decision], index) => {
    const action = record.reloadActions[index];
    return action.phase === phase && action.expect === decision && Object.values(boundaryChecks(action, decision)).every(value => value === true);
  });
}
