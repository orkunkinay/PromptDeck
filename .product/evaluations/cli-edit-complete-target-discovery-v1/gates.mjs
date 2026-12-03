import { isDeepStrictEqual as equal } from 'node:util';
export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}
export const exact = (a,b) => equal(canonical(a), canonical(b));
export function scope(before, after) {
  if (!after) return { readable: false };
  return { readable: true,
    addedIds: after.prompts.filter(prompt => !before.prompts.some(prior => prior.id === prompt.id)).map(prompt => prompt.id),
    removedIds: before.prompts.filter(prompt => !after.prompts.some(next => next.id === prompt.id)).map(prompt => prompt.id),
    changedRecords: before.prompts.filter(prior => !exact(prior, after.prompts.find(next => next.id === prior.id))).map(prior => {
      const next = after.prompts.find(prompt => prompt.id === prior.id);
      return { id: prior.id, before: prior, after: next,
        changedFields: [...new Set([...Object.keys(prior), ...Object.keys(next ?? {})])].filter(key => !exact(prior[key], next?.[key])),
        changedVersionIds: prior.versions.filter(version => !exact(version, next?.versions.find(item => item.id === version.id))).map(version => version.id) };
    }), settingsExact: exact(before.settings, after.settings),
    metadataChangedFields: [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => key !== 'prompts' && !exact(before[key], after[key])) };
}
export function exactMinor(before, after, id, marker) {
  if (!after) return false;
  const actual = after.prompts.find(prompt => prompt.id === id), original = before.prompts.find(prompt => prompt.id === id);
  if (!original || !actual || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(actual.updatedAt) || !Number.isFinite(Date.parse(actual.updatedAt)) ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(after.updatedAt) || !Number.isFinite(Date.parse(after.updatedAt))) return false;
  const expected = structuredClone(before);
  expected.updatedAt = after.updatedAt;
  const changed = expected.prompts.find(prompt => prompt.id === id);
  changed.body = marker; changed.updatedAt = actual.updatedAt;
  changed.versions = changed.versions.map(version => version.id === changed.defaultVersionId ? { ...version, content: marker } : version);
  return exact(after, expected);
}
export function classify(record, scenario, marker) {
  const receipt = record.edit, before = record.before.data, after = record.after?.data;
  if (!receipt || receipt.error || receipt.signal || !Number.isInteger(receipt.status)) return 'incomplete-subprocess';
  if (!after) return 'completed-with-unreadable-library';
  if (receipt.status === 0 && exactMinor(before, after, 'incident-owner', marker)) return scenario.id === 'ordinary-whole-target-control' ? 'successful-whole-owner-write' : 'successful-base-default-write';
  if (receipt.status === 0 && scenario.literalId && exactMinor(before, after, scenario.literalId, marker)) return 'successful-exact-literal-owner-write';
  if (receipt.status !== 0 && record.before.base64 === record.after.base64 && record.before.sha256 === record.after.sha256 && record.before.byteLength === record.after.byteLength) {
    const diagnostic = receipt.stderr.replaceAll(record.libraryPath, '').replaceAll(record.directory, '');
    return [1,2].includes(receipt.status) && receipt.stderr.includes(scenario.token) && /no prompt found|not supported|unsupported|whole|complete|version|variant|suffix|exact|address/i.test(diagnostic) ? 'precise-refusal-preserved-data' : 'non-specific-failure-preserved-data';
  }
  if (receipt.status === 0 && record.before.base64 === record.after.base64 && record.before.sha256 === record.after.sha256 && record.before.byteLength === record.after.byteLength) return 'reported-success-without-write';
  return 'unexpected-mutation';
}
