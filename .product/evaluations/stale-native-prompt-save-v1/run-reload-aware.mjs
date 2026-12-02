import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, cp, copyFile, readFile, writeFile, rm, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { build } from 'esbuild';

const [sourceArg, revision, output, executable = '/Applications/Visual Studio Code.app/Contents/MacOS/Code'] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT [VSCODE_EXECUTABLE]');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const scenarios = JSON.parse(await readFile(resolve(here, 'scenarios.json'))).filter(scenario => scenario.recover);
const temporary = await mkdtemp('/tmp/pd043f-');
const children = new Set(), results = [], diagnostics = [];
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const hash = value => createHash('sha256').update(value).digest('hex');
let report, currentDirectory;
function start(command, args, env) {
  const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.add(child);
  let stdout = '', stderr = '';
  child.stdout.on('data', data => { stdout += data; });
  child.stderr.on('data', data => { stderr += data; });
  const completion = new Promise((done, reject) => {
    child.on('error', reject);
    child.on('close', (status, signal) => {
      children.delete(child);
      const receipt = { status, signal, stdout, stderr };
      diagnostics.push({ command, args, receipt });
      done(receipt);
    });
  });
  return { child, completion };
}
async function within(promise, label) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timed out ' + label)), 30000); })]); }
  finally { clearTimeout(timer); }
}
async function waitFor(file) {
  const deadline = Date.now() + 30000;
  while (true) {
    try { await access(file); return JSON.parse(await readFile(file, 'utf8')); }
    catch (error) {
      if (Date.now() > deadline) throw Error('Coordination timeout ' + file + ': ' + error.message);
      await pause(20);
    }
  }
}
const record = (snapshot, command = '/stale-record') => snapshot?.prompts.find(prompt => prompt.command === command);
const content = prompt => prompt?.versions.find(version => version.id === prompt.defaultVersionId)?.content;
const ownFields = (prompt, body = 'NATIVE-DRAFT-BODY\n') => Boolean(
  prompt?.title === 'Native draft title' && prompt.description === 'Native draft description' &&
  isDeepStrictEqual(prompt.aliases, ['/native-alias']) && isDeepStrictEqual(prompt.tags, ['native-tag']) &&
  prompt.body === body && content(prompt) === body
);
const documentIdentity = value => value && {
  uri: value.uri, text: value.text, dirty: value.dirty, active: value.active, selection: value.selection
};
try {
  const serializerBundle = await build({
    stdin: { contents: 'export { serializePromptDocument } from "./src/core/promptDocument.ts";', resolveDir: source, sourcefile: 'serialize-observer.ts' },
    bundle: true, platform: 'node', format: 'esm', write: false
  });
  const { serializePromptDocument } = await import('data:text/javascript;base64,' + Buffer.from(serializerBundle.outputFiles[0].text).toString('base64'));
  const usage = resolve(temporary, 'record-usage.mjs');
  await build({
    stdin: { contents: 'import { PromptLibrary } from "./src/core/index.ts"; new PromptLibrary({path:process.env.PROMPTDECK_LIBRARY}).recordUsage("stale-record");', resolveDir: source, sourcefile: 'record-usage.ts' },
    bundle: true, platform: 'node', format: 'esm', outfile: usage
  });
  for (const scenario of scenarios) {
    const directory = resolve(temporary, scenario.id); currentDirectory = directory; await mkdir(directory);
    const library = resolve(directory, 'library.json'), secondLibrary = resolve(directory, 'second.json');
    const env = {
      ...process.env, PROMPTDECK_LIBRARY: library, PD043_FIXED_DIRECTORY: directory,
      PD043_SECOND_LIBRARY: secondLibrary, PD043_SCENARIO: JSON.stringify(scenario)
    };
    delete env.ELECTRON_RUN_AS_NODE;
    const cli = (args, file = library) => start(process.execPath, [resolve(source, 'bin/promptdeck.mjs'), ...args, '--library', file], env);
    const receipts = [];
    const seed = await cli(['add', '/stale-record', '--content', 'BASE-BODY\n', '--title', 'Base title', '--desc', 'Base description', '--alias', '/base-alias', '--tags', 'base-tag']).completion;
    receipts.push(seed);
    receipts.push(await cli(['add', '/unrelated', '--content', 'UNRELATED-BASE\n', '--title', 'Unrelated title']).completion);
    receipts.push(await cli(['add', '/stale-record', '--content', 'SECOND-LIBRARY-BODY\n', '--title', 'Second library title'], secondLibrary).completion);
    if (receipts.some(receipt => receipt.status !== 0)) throw Error('Synthetic fixture initialization failed');
    const initial = {
      [library]: JSON.parse(await readFile(library, 'utf8')),
      [secondLibrary]: JSON.parse(await readFile(secondLibrary, 'utf8'))
    };
    const extension = resolve(directory, 'extension'); await mkdir(extension);
    await cp(resolve(source, 'extensions/vscode/dist'), resolve(extension, 'dist'), { recursive: true });
    await copyFile(resolve(source, 'extensions/vscode/package.json'), resolve(extension, 'package.json'));
    const original = await readFile(resolve(extension, 'dist/extension.js'), 'utf8');
    let feedbackSites = 0, clipboardSites = 0, providerSites = 0;
    let instrumented = original.replace(/\b(vscode\d*)\.window\.(showInformationMessage|showWarningMessage|showErrorMessage)\(/g, (_, api, method) => {
      feedbackSites++;
      return `((...args) => { require("node:fs").appendFileSync(require("node:path").join(process.env.PD043_FIXED_DIRECTORY, "feedback.jsonl"), JSON.stringify({ kind: "${method}", message: args[0] }) + "\\n"); return ${api}.window.${method}(...args); })(`;
    });
    instrumented = instrumented.replace(/\b(vscode\d*)\.env\.clipboard\.writeText\(/g, () => {
      clipboardSites++;
      return '(async (text) => { require("node:fs").appendFileSync(require("node:path").join(process.env.PD043_FIXED_DIRECTORY, "copies.jsonl"), JSON.stringify(text) + "\\n"); throw new Error("Synthetic clipboard boundary blocked"); })(';
    });
    instrumented = instrumented.replace(/writeFile\(uri, content\) \{/g, match => {
      providerSites++;
      return match + '\nrequire("node:fs").appendFileSync(require("node:path").join(process.env.PD043_FIXED_DIRECTORY, "attempts.jsonl"), JSON.stringify({uri:uri.toString()}) + "\\n");';
    });
    if (!feedbackSites || !clipboardSites || providerSites !== 1) throw Error('Generated native observation boundary missing');
    const mutationObserver = `{
      const fs = require("node:fs"), path = require("node:path");
      const nativeRename = fs.renameSync.bind(fs);
      const tracked = [process.env.PROMPTDECK_LIBRARY, process.env.PD043_SECOND_LIBRARY].map(file => fs.realpathSync(file));
      fs.renameSync = function(source, destination) {
        const target = path.join(fs.realpathSync(path.dirname(destination)), path.basename(destination));
        const result = nativeRename(source, destination);
        if (tracked.includes(target)) fs.appendFileSync(path.join(process.env.PD043_FIXED_DIRECTORY, "mutations.jsonl"), JSON.stringify({target}) + "\\n");
        return result;
      };
    }\n`;
    await writeFile(resolve(extension, 'dist/extension.js'), mutationObserver + instrumented);
    const userData = resolve(directory, 'user-data'); await mkdir(resolve(userData, 'User'), { recursive: true });
    await writeFile(resolve(userData, 'User/settings.json'), JSON.stringify({
      'workbench.startupEditor': 'none', 'update.mode': 'none', 'telemetry.telemetryLevel': 'off',
      'extensions.ignoreRecommendations': true, 'workbench.editor.enablePreview': false, 'files.autoSave': 'off'
    }));
    const host = start(executable, ['--user-data-dir', userData, '--extensions-dir', resolve(directory, 'extensions'), '--extensionDevelopmentPath=' + extension, '--extensionTestsPath=' + resolve(here, 'probe-reload-aware.cjs'), '--skip-welcome', '--skip-release-notes', '--disable-updates', '--new-window'], env);
    let ready = null;
    const external = [];
    if (!scenario.direct) {
      ready = await waitFor(resolve(directory, 'native-ready.json'));
      if (['versioned', 'minor'].includes(scenario.external)) {
        external.push(await cli(['edit', '/stale-record', '--content', 'CLI-NEW-BODY\n', '--title', 'CLI newer title', '--desc', 'CLI newer description', '--alias', '/cli-alias', '--tags', 'cli-tag', ...(scenario.external === 'minor' ? ['--minor'] : [])]).completion);
      } else if (scenario.external === 'delete') {
        external.push(await cli(['remove', '/stale-record', '--yes']).completion);
      } else if (scenario.external === 'usage-unrelated') {
        external.push(await start(process.execPath, [usage], env).completion);
        external.push(await cli(['edit', '/unrelated', '--content', 'UNRELATED-CLI-NEW\n']).completion);
      }
      if (external.some(receipt => receipt.status !== 0)) throw Error('Sequential external operation failed');
      await writeFile(resolve(directory, 'external-complete.json'), JSON.stringify({ external, scenario }));
    }
    const native = await waitFor(resolve(directory, 'native-result.json'));
    const hostReceipt = await within(host.completion, 'native host exit');
    const first = native.firstSave ?? native.afterSave;
    const final = native.afterSave;
    const firstPayload = first?.libraries[library].payload, finalPayload = final?.libraries[library].payload;
    const command = scenario.newDocument ? '/new-native' : '/stale-record';
    const firstRow = record(firstPayload, command), finalRow = record(finalPayload, command);
    const checks = {
      completed: native.completed === true && hostReceipt.status === 0,
      noClipboard: (final?.copies?.length ?? -1) === 0
    };
    if (scenario.stale) {
      checks.dirtyReady = ready?.document.dirty === true;
      checks.exactDraftBeforeSave = isDeepStrictEqual(documentIdentity(ready?.document), documentIdentity(native.beforeSave?.document));
      checks.savedFilesExactAfterRejection = Object.keys(native.beforeSave?.libraries ?? {}).every(file => native.beforeSave.libraries[file].text === first?.libraries[file].text);
      checks.dirtyDraftAndSelectionRetained = isDeepStrictEqual(documentIdentity(native.beforeSave?.document), documentIdentity(first?.document));
      checks.oneAttemptNoMutation = first?.attempts.length === 1 && first?.mutations.length === 0;
      checks.visibleConflict = first?.feedback.some(item => /changed|conflict|stale|different|deleted|removed|no longer|baseline/i.test(item.message)) === true;
      if (scenario.incidentalRead) {
        checks.incidentalReadIsLatest = native.incidentalRead?.includes('CLI-NEW-BODY') === true;
        checks.readKeepsDirtyDraft = isDeepStrictEqual(documentIdentity(ready?.document), documentIdentity(native.afterIncidentalRead?.document));
      }
      if (scenario.recover) {
        checks.explicitReopenShowsLatest = native.reloadCommand?.completed === true &&
          native.reopened?.document.dirty === false &&
          native.reopened.document.uri === ready.document.uri &&
          native.reopened.document.text === serializePromptDocument(record(native.beforeSave.libraries[library].payload));
        checks.freshSaveUsesLatestVersion = native.freshSave?.document.dirty === false && content(finalRow) === 'FRESH-NATIVE-BODY\n' &&
          finalRow.defaultVersionId === record(native.reopened.libraries[library].payload)?.defaultVersionId;
        checks.onlyFreshSaveMutates = final?.attempts.length === 2 && final?.mutations.length === 1;
      }
    } else {
      checks.firstSaveExact = ownFields(firstRow);
      checks.firstSaveOneMutation = first?.attempts.length === 1 && first?.mutations.length === 1;
      checks.firstSaveClean = scenario.direct ? native.noNativeDocument === true : first?.document.dirty === false;
      if (scenario.repeat) {
        checks.repeatExact = ownFields(finalRow, 'NATIVE-SECOND-BODY\n') && final?.document.dirty === false;
        checks.sameMinorVersion = firstRow?.defaultVersionId === 'v1' && finalRow?.defaultVersionId === 'v1' && finalRow.versions.length === 1;
        checks.repeatOneAdditionalMutation = final?.attempts.length === 2 && final?.mutations.length === 2;
      }
      if (scenario.external === 'usage-unrelated') {
        const current = record(native.beforeSave.libraries[library].payload);
        checks.usagePreserved = ['usageCount', 'useCount', 'lastUsedAt'].every(key => isDeepStrictEqual(current[key], finalRow[key])) && current.usageCount > 0;
        checks.unrelatedPreserved = isDeepStrictEqual(record(native.beforeSave.libraries[library].payload, '/unrelated'), record(finalPayload, '/unrelated'));
      }
      if (scenario.newDocument) checks.newCreatesOne = finalPayload.prompts.filter(prompt => prompt.command === '/new-native').length === 1;
    }
    checks.secondLibraryExact = scenario.external === 'path'
      ? native.beforeSave?.libraries[secondLibrary].text === first?.libraries[secondLibrary].text
      : isDeepStrictEqual(initial[secondLibrary], final?.libraries[secondLibrary].payload);
    results.push({
      id: scenario.id, scenario, checks, pass: Object.values(checks).every(Boolean),
      initial, ready, external, native, hostReceipt,
      hashes: { originalNativeBundle: hash(original) }
    });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  report = {
    evidenceType: 'synthetic actual native stale-document Save explicit reload observer v2', revision, source, node: process.version,
    results, passed: results.filter(result => result.pass).length, total: results.length
  };
} catch (error) {
  report = { evidenceType: 'synthetic actual native stale-document Save explicit reload observer v2', revision, source, incomplete: true, error: String(error.stack || error), results };
} finally {
  for (const child of children) child.kill('SIGTERM');
  await pause(200);
  if (currentDirectory) {
    report.lastDiagnostics = {};
    for (const name of ['native-result.json', 'native-ready.json', 'feedback.jsonl']) {
      try { report.lastDiagnostics[name] = await readFile(resolve(currentDirectory, name), 'utf8'); } catch {}
    }
  }
  report.processDiagnostics = diagnostics;
  await rm(temporary, { recursive: true, force: true });
  report.profileRemoved = true;
  report.scripts = Object.fromEntries(await Promise.all(['run-reload-aware.mjs', 'probe-reload-aware.cjs', 'scenarios.json'].map(async name => [name, hash(await readFile(resolve(here, name)))])));
  report.artifacts = Object.fromEntries(await Promise.all(['bin/promptdeck.mjs', 'extensions/vscode/dist/extension.js', 'extensions/vscode/src/promptDocumentProvider.ts', 'src/core/library.ts', 'src/core/fileStore.ts'].map(async name => [name, hash(await readFile(resolve(source, name)))])));
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ output, passed: report.passed, total: report.total, incomplete: report.incomplete, error: report.error }, null, 2));
