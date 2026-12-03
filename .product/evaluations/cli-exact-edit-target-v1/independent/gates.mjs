import { isDeepStrictEqual as equal } from 'node:util';
import { exact, exactMinor } from '../../cli-edit-complete-target-discovery-v1/gates.mjs';
export { exact };
function validDate(value) { return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)); }
export function exactNew(before, after, id, body) {
  const prior = before?.prompts.find(p => p.id === id), actual = after?.prompts.find(p => p.id === id);
  const added = actual?.versions.at(-1);
  if (!prior || !added || !validDate(actual.updatedAt) || !validDate(after.updatedAt) || !validDate(added.createdAt)) return false;
  const next = 'v' + (Math.max(...prior.versions.map(v => Number(v.id.slice(1)))) + 1);
  const expected = structuredClone(before); expected.updatedAt = after.updatedAt;
  expected.prompts = expected.prompts.map(p => p.id !== id ? p : {
    ...p, body, updatedAt: actual.updatedAt, defaultVersionId: next,
    versions: [...p.versions.map(v => ({ ...v, isDefault: false })), {
      id: next, promptId: id, label: 'Current default', content: body,
      changelog: 'Saved edit', createdAt: added.createdAt, createdBy: 'local user', isDefault: true
    }]
  });
  return exact(after, expected);
}
export function exactFirstSeed(reference, actual, id, body, referenceWindow, actualWindow) {
  if (!reference?.prompts || !actual?.prompts || !referenceWindow || !actualWindow) return false;
  const expected = structuredClone(reference);
  const owner = expected.prompts.find(p => p.id === id);
  if (!owner) return false;
  owner.body = body;
  owner.variables = {}; // marker has no placeholders; actual edit intentionally clears only this owner's definitions
  owner.versions = owner.versions.map(v => v.id === owner.defaultVersionId ? { ...v, content: body } : v);
  function projection(value, window) {
    if (Array.isArray(value)) return value.map(v => projection(v, window));
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, v]) => {
      if (!['createdAt', 'updatedAt'].includes(key)) return [key, projection(v, window)];
      if (!validDate(v) || Date.parse(v) < window.startedAt || Date.parse(v) > window.finishedAt) throw Error('First-use timestamp outside actual invocation');
      return [key, 'VALIDATED_DYNAMIC_TIMESTAMP'];
    }));
  }
  try { return exact(projection(actual, actualWindow), projection(expected, referenceWindow)); }
  catch { return false; }
}
export function assess(record, scenario, fixture) {
  const process = record.edit;
  const noInput = scenario.route.startsWith('no-input');
  const first = scenario.route.includes('first') || scenario.route === 'first-positive';
  const refusal = scenario.ownerId === null;
  const editor = scenario.route.startsWith('editor');
  const normal = record.before?.data;
  const after = record.after?.data;
  const unchanged = record.before?.base64 === record.after?.base64 && record.before?.mtimeNs === record.after?.mtimeNs;
  const editorInvoked = Boolean(record.editorOpened);
  const diagnostic = (process?.stderr ?? '').replaceAll(record.directory, '<OWNED>');
  const common = {
    completeProcess: process?.reaped && !process.error && !process.signal && Number.isInteger(process.status),
    exactPrecondition: record.exactSetup === true,
    noSignalOrOutputCap: !record.failure && !record.outputCap && !record.processFault,
    reuseReadback: record.readbackVerified !== false,
    reuseControls: record.reuseControlsVerified !== false,
    streamsDoNotLeakDraft: !process?.stdout.includes(fixture.editorMarker) && !process?.stderr.includes(fixture.editorMarker)
  };
  const checks = refusal ? {
    rejected: process?.status !== 0,
    targetGuidance: diagnostic.includes(scenario.token) && /whole|complete|ambiguous|no prompt|not found|unique/i.test(diagnostic) && !/Updated\s/.test(diagnostic),
    exactBytesMtimeOrAbsence: unchanged,
    noFirstUseInitialization: !first || !record.after?.exists && record.futureParentAbsent,
    editorNeverInvoked: !editorInvoked,
    noResidualFiles: record.residualFileSetExact === true
  } : noInput ? {
    success: process?.status === 0,
    noChangeGuidance: /no changes|nothing.*change|without.*change/i.test(process?.stderr ?? '') && /--content|--edit|--title/.test(process?.stderr ?? ''),
    exactBytesMtimeOrAbsence: unchanged,
    noFirstUseInitialization: !first || !record.after?.exists && record.futureParentAbsent,
    editorNeverInvoked: !editorInvoked,
    noResidualFiles: record.residualFileSetExact === true
  } : scenario.route === 'first-positive' ? {
    success: process?.status === 0,
    initialized: record.before?.exists === false && record.after?.exists === true,
    exactSeedScope: exactFirstSeed(record.seedReference?.data, after, scenario.ownerId, fixture.marker,
      record.seedReferenceProcess, process),
    onlyOneOwner: after?.prompts.filter(p => p.id === scenario.ownerId).length === 1
  } : {
    success: process?.status === 0,
    exactOwnerAndAllOtherData: scenario.route.endsWith('new')
      ? exactNew(normal, after, scenario.ownerId, editor ? fixture.editorMarker : fixture.marker)
      : exactMinor(normal, after, scenario.ownerId, editor ? fixture.editorMarker : fixture.marker),
    editorPathVerified: !editor || editorInvoked && record.editorInvocationCount === 1 && record.editorOutcome?.initial === record.editorOpened.initial &&
      record.editorOpened.initial.includes(normal.prompts.find(p => p.id === scenario.ownerId).body) && record.editorProcessAbsent
  };
  return { observationValid: Object.values(common).every(Boolean), checks: { ...common, ...checks },
    passed: Object.values(common).every(Boolean) && Object.values(checks).every(Boolean) };
}
export function assessStale(record, fixture) {
  const checks = {
    genuinelyOpened: record.editorOpened?.initial.includes(record.before.data.prompts.find(p => p.id === 'literal-alias').body),
    concurrentAcknowledged: record.concurrent?.status === 0 && exactMinor(record.before.data, record.beforeRelease.data, 'literal-alias', fixture.concurrentMarker),
    actualEditedExit: record.editorOutcome?.edited.endsWith(fixture.editorMarker),
    explicitConflict: record.edit?.status !== 0 && (record.edit?.stderr ?? '').replaceAll(record.directory, '<OWNED>').includes('This prompt changed since the editor opened.'),
    concurrentExactBytesMtime: Boolean(record.beforeRelease && record.after) && record.beforeRelease.base64 === record.after.base64 && record.beforeRelease.mtimeNs === record.after.mtimeNs,
    retainedPrivateAdvertised: record.retained?.some(r => r.exactEditedBytes && r.private && r.advertised),
    oneEditorOnly: record.editorInvocationCount === 1 && record.editorProcessAbsent,
    noDraftLeak: !record.edit?.stdout.includes(fixture.editorMarker) && !record.edit?.stderr.includes(fixture.editorMarker),
    processComplete: record.edit?.reaped && !record.edit.error && !record.edit.signal && !record.failure
  };
  return { observationValid: checks.genuinelyOpened && checks.concurrentAcknowledged && checks.actualEditedExit && checks.processComplete,
    passed: Object.values(checks).every(Boolean), checks };
}
