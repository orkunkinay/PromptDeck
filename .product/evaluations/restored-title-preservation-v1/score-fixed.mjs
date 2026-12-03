import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [path] = process.argv.slice(2);
if (!path) throw new Error('Usage: score-fixed.mjs OBSERVATION_RAW');
const bytes = readFileSync(path);
const raw = JSON.parse(bytes);
const expectedIds = ['p93-a', 'p93-b'];
const validity = Object.values(raw.validity ?? {});
const validObservation = !raw.observerFailure && validity.length === 10 && validity.every(check => check === true) &&
  raw.browserCloseEvent === true && raw.cleanup?.closeCompleted && raw.cleanup?.ownedTemporaryRemoved && !raw.cleanup?.deadlineHit;

const groups = expectedIds.map(id => {
  const record = raw.observation?.find(entry => entry.id === id);
  const cli = raw.queries?.find(query => query.id === id && query.surface === 'cli');
  const browser = raw.queries?.find(query => query.id === id && query.surface === 'browser');
  const complete = validObservation && Boolean(record && cli && browser);
  const storedTitles = complete && record.cliTitle === record.inputTitle && record.browserTitle === record.inputTitle;
  const exportedTitles = complete && record.cliExportTitle === record.inputTitle && record.browserExportTitle === record.inputTitle;
  const titleOnlyRetrieval = complete && cli.matches.some(match => (match.prompt?.id ?? match.id) === id) &&
    browser.actualQuery === cli.query && browser.resultIds.includes(id);
  const exactCommandTitles = complete && cli.resolved.title === record.inputTitle && browser.exact.title === record.inputTitle;
  return { id, storedTitles: Boolean(storedTitles), exportedTitles: Boolean(exportedTitles),
    titleOnlyRetrieval: Boolean(titleOnlyRetrieval), exactCommandTitles: Boolean(exactCommandTitles),
    passed: Boolean(storedTitles && exportedTitles && titleOnlyRetrieval && exactCommandTitles) };
});
const count = key => [groups.filter(group => group[key]).length, groups.length];
const complete = Boolean(validObservation && raw.observation?.length === expectedIds.length && raw.queries?.length === 2 * expectedIds.length);
console.log(JSON.stringify({
  kind: 'Prospective matched title restore preservation score', revision: raw.sourceRevision,
  rawSha256: createHash('sha256').update(bytes).digest('hex'),
  validObservation: complete, validityChecks: [validity.filter(Boolean).length, validity.length],
  groups: count('passed'), storedTitles: count('storedTitles'), exportedTitles: count('exportedTitles'),
  titleOnlyRetrieval: count('titleOnlyRetrieval'), exactCommandTitles: count('exactCommandTitles'), outcomes: groups
}, null, 2));
if (!complete) process.exitCode = 1;
