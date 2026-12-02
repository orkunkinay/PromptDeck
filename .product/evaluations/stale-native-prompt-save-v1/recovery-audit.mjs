import { readFile, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { createHash } from 'node:crypto';

const [input, output] = process.argv.slice(2);
if (!output) throw Error('Usage: recovery-audit.mjs RAW_JSON OUTPUT_JSON');
const bytes = await readFile(input);
const raw = JSON.parse(bytes);
const recovery = raw.results.find(result => result.id === 'stale-explicit-reopen-fresh-save');
if (!recovery?.native?.reopened || !recovery?.native?.freshSave) throw Error('Completed native recovery evidence required');
const native = recovery.native;
const library = Object.keys(native.beforeSave.libraries)[0];
const record = observation => observation.libraries[library].payload.prompts.find(prompt => prompt.command === '/stale-record');
const latest = record(native.beforeSave), reopened = record(native.reopened), fresh = record(native.freshSave);
const metadata = prompt => ({
  id: prompt.id, title: prompt.title, command: prompt.command, aliases: prompt.aliases,
  tags: prompt.tags, description: prompt.description, defaultVersionId: prompt.defaultVersionId,
  variants: prompt.variants, variables: prompt.variables, createdAt: prompt.createdAt
});
const expectedVersions = latest.versions.map(version => version.id === latest.defaultVersionId
  ? { ...version, content: 'FRESH-NATIVE-BODY\n' }
  : version);
const checks = {
  explicitReopenMetadataIsLatest: isDeepStrictEqual(metadata(reopened), metadata(latest)),
  freshSaveKeepsLatestMetadata: isDeepStrictEqual(metadata(fresh), metadata(latest)),
  freshSaveChangesOnlyDefaultVersionBody: isDeepStrictEqual(fresh.versions, expectedVersions),
  freshBodyExact: fresh.body === 'FRESH-NATIVE-BODY\n'
};
const report = {
  evidenceType: 'static supplementary raw recovery audit frozen before candidate',
  revision: raw.revision, inputSha256: createHash('sha256').update(bytes).digest('hex'),
  checks, passed: Object.values(checks).filter(Boolean).length, total: Object.keys(checks).length
};
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
