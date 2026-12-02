import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const jsYaml = require('js-yaml');
const entry = require.resolve('js-yaml');
const packagePath = resolve(dirname(entry), 'package.json');
const packageData = JSON.parse(await readFile(packagePath));
const source = JSON.parse(await readFile(resolve(here, 'first-mislabeled-source.json')));
const results = [];
for (const observation of source.results) {
  const bytes = await readFile(resolve(here, observation.id + '.md'));
  const text = bytes.toString('utf8');
  const header = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!header) throw Error('Frontmatter boundary missing');
  let value, error;
  try { value = jsYaml.load(header[1], { schema: jsYaml.CORE_SCHEMA, json: false }); }
  catch (failure) { error = { name: failure.name, message: failure.message }; }
  results.push({
    id: observation.id, downloadedSha256: createHash('sha256').update(bytes).digest('hex'),
    sameRecordedBytes: createHash('sha256').update(bytes).digest('hex') === observation.download.sha256,
    value, error,
    agreesWithFirstParser: error ? observation.parsed.errors.length > 0 : isDeepStrictEqual(value, observation.parsed.value),
    tagStringsExact: isDeepStrictEqual(value?.tags, observation.fixture.tags)
  });
}
const report = {
  evidenceType: 'offline second independent safe parser audit of the original downloaded bytes',
  package: 'js-yaml', version: packageData.version, entry,
  entrySha256: createHash('sha256').update(await readFile(entry)).digest('hex'),
  schema: 'CORE_SCHEMA', customTypes: false, newDependency: false, browserLaunch: false, results
};
await writeFile(resolve(here, 'parser-agreement.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ parser: packageData.version, cases: results.map(({id,agreesWithFirstParser,tagStringsExact,error}) => ({id,agreesWithFirstParser,tagStringsExact,error})) }, null, 2));
