import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, cp, copyFile, readFile, writeFile, rm, access, stat, utimes } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { build } from 'esbuild';
const [sourceArg, revision, output, executable = '/Applications/Visual Studio Code.app/Contents/MacOS/Code'] = process.argv.slice(2);
if (!output)
    throw Error('Usage: run.mjs SOURCE REVISION OUTPUT [VSCODE_EXECUTABLE]');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const scenarios = JSON.parse(await readFile(resolve(here, 'rebind-scenarios.json')));
const root = await mkdtemp('/tmp/pd043-i-'), children = new Set(), diagnostics = [], results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pause = ms => new Promise(done => setTimeout(done, ms));
const record = state => state.prompts.find(prompt => prompt.command === '/independent-save');
function start(command, args, env) {
    const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    children.add(child);
    let stdout = '', stderr = '';
    child.stdout.on('data', data => { stdout += data; });
    child.stderr.on('data', data => { stderr += data; });
    const completion = new Promise((done, reject) => {
        child.on('error', reject);
        child.on('close', (status, signal) => { children.delete(child); const receipt = { status, signal, stdout, stderr }; diagnostics.push({ command, args, receipt }); done(receipt); });
    });
    return { child, completion };
}
async function within(promise, label, ms = 30000) {
    let timer;
    try {
        return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Timed out ' + label)), ms); })]);
    }
    finally {
        clearTimeout(timer);
    }
}
async function waitFor(file) {
    const deadline = Date.now() + 30000;
    while (true) {
        try {
            await access(file);
            return JSON.parse(await readFile(file, 'utf8'));
        }
        catch (error) {
            if (Date.now() > deadline)
                throw Error('Coordination timeout ' + file + ': ' + error.message);
            await pause(20);
        }
    }
}
let report, currentDirectory;
try {
    const helper = resolve(root, 'usage.cjs');
    await build({ stdin: { contents: `import { PromptLibrary } from ${JSON.stringify(resolve(source, 'src/core/index.ts'))}; new PromptLibrary({path:process.argv[2]}).recordUsage(process.argv[3]);`, resolveDir: source }, bundle: true, platform: 'node', target: 'node18', format: 'cjs', outfile: helper });
    for (const [index, scenario] of scenarios.entries()) {
        const directory = resolve(root, String(index));
        currentDirectory = directory;
        await mkdir(directory);
        const library = resolve(directory, 'library.json'), secondLibrary = resolve(directory, 'second.json');
        const env = { ...process.env, PROMPTDECK_LIBRARY: library, PD043_DIRECTORY: directory, PD043_SCENARIO: JSON.stringify(scenario) };
        delete env.ELECTRON_RUN_AS_NODE;
        const cli = (args, file = library) => start(process.execPath, [resolve(source, 'bin/promptdeck.mjs'), ...args, '--library', file], { ...env, PROMPTDECK_LIBRARY: file });
        const seed = await cli(['add', '/independent-save', '--content', 'BASE-BODY\n', '--title', 'Independent origin', '--desc', 'Independent description', '--alias', '/independent-origin', '--tags', 'independent-tag']).completion;
        if (seed.status !== 0)
            throw Error('Synthetic native baseline seed failed');
        const initialBytes = await readFile(library), initial = JSON.parse(initialBytes), initialStat = await stat(library);
        let secondInitial;
        if (scenario.external === 'switch-library') {
            const receipt = await cli(['add', '/independent-save', '--content', 'BASE-BODY\n', '--title', 'Independent origin', '--desc', 'Independent description', '--alias', '/independent-origin', '--tags', 'independent-tag'], secondLibrary).completion;
            if (receipt.status !== 0)
                throw Error('Second file fixture failed');
            secondInitial = await readFile(secondLibrary);
        }
        const extension = resolve(directory, 'extension');
        await mkdir(extension);
        await cp(resolve(source, 'extensions/vscode/dist'), resolve(extension, 'dist'), { recursive: true });
        await copyFile(resolve(source, 'extensions/vscode/package.json'), resolve(extension, 'package.json'));
        const original = await readFile(resolve(extension, 'dist/extension.js'), 'utf8');
        let feedbackSites = 0, copySites = 0, writeSites = 0;
        let instrumented = original.replace(/\b(vscode\d*)\.window\.(showInformationMessage|showWarningMessage|showErrorMessage)\(/g, (_, api, method) => {
            feedbackSites++;
            return `((...args)=>{require("node:fs").appendFileSync(require("node:path").join(process.env.PD043_DIRECTORY,"feedback.jsonl"),JSON.stringify({kind:"${method}",message:args[0]})+"\\n");return ${api}.window.${method}(...args);})(`;
        });
        instrumented = instrumented.replace(/\b(vscode\d*)\.env\.clipboard\.writeText\(/g, () => {
            copySites++;
            return '(async(text)=>{require("node:fs").appendFileSync(require("node:path").join(process.env.PD043_DIRECTORY,"copies.jsonl"),JSON.stringify(text)+"\\n");throw Error("Synthetic clipboard blocked");})(';
        });
        instrumented = instrumented.replace(/writeFile\(uri, content\) \{/g, () => {
            writeSites++;
            return 'writeFile(uri, content) { require("node:fs").appendFileSync(require("node:path").join(process.env.PD043_DIRECTORY,"provider-writes.jsonl"),JSON.stringify({uri:uri.toString(),bytes:content.length})+"\\n");';
        });
        if (!feedbackSites || !copySites || writeSites !== 1)
            throw Error('Native observation boundary missing');
        await writeFile(resolve(extension, 'dist/extension.js'), instrumented);
        const userData = resolve(directory, 'data');
        await mkdir(resolve(userData, 'User'), { recursive: true });
        await writeFile(resolve(userData, 'User/settings.json'), JSON.stringify({ 'workbench.startupEditor': 'none', 'update.mode': 'none', 'telemetry.telemetryLevel': 'off', 'extensions.ignoreRecommendations': true, 'workbench.editor.enablePreview': false, 'files.autoSave': 'off' }));
        const host = start(executable, ['--user-data-dir', userData, '--extensions-dir', resolve(directory, 'extensions'), '--extensionDevelopmentPath=' + extension, '--extensionTestsPath=' + resolve(here, 'rebind-probe.cjs'), '--skip-welcome', '--skip-release-notes', '--disable-updates', '--new-window'], env);
        const ready = await waitFor(resolve(directory, 'native-ready.json'));
        let external;
        if (scenario.external === 'minor-controlled-timestamp') {
            external = await cli(['edit', '/independent-save', '--content', 'NEXT-BODY\n', '--minor']).completion;
            if (external.status !== 0)
                throw Error('Actual minor edit failed');
            const changed = JSON.parse(await readFile(library));
            const row = record(changed);
            row.updatedAt = record(initial).updatedAt;
            changed.updatedAt = initial.updatedAt;
            await writeFile(library, JSON.stringify(changed, null, 2) + '\n');
            await utimes(library, initialStat.atime, initialStat.mtime);
            external.controlledTimestamp = { promptUpdatedAt: row.updatedAt, libraryUpdatedAt: changed.updatedAt, statMtimeMs: (await stat(library)).mtimeMs, bodyEqualLength: row.body.length === record(initial).body.length };
        }
        else if (scenario.external === 'remove') {
            external = await cli(['remove', '/independent-save']).completion;
            if (external.status !== 0)
                throw Error('Actual CLI deletion failed');
        }
        else if (scenario.external === 'controlled-replacement') {
            const changed = JSON.parse(await readFile(library));
            const old = record(changed);
            const replacement = { ...old, id: 'replacement-origin', versions: old.versions.map(version => ({ ...version, promptId: 'replacement-origin' })) };
            changed.prompts = changed.prompts.map(prompt => prompt.id === old.id ? replacement : prompt);
            await writeFile(library, JSON.stringify(changed, null, 2) + '\n');
            external = { controlledReplacement: true, oldId: old.id, newId: replacement.id };
        }
        else if (scenario.external === 'controlled-version') {
            const changed = JSON.parse(await readFile(library));
            const old = record(changed);
            const current = old.versions.find(version => version.id === old.defaultVersionId);
            old.versions = [...old.versions.map(version => ({ ...version, isDefault: false })), { ...current, id: 'v-new-origin', isDefault: true }];
            old.defaultVersionId = 'v-new-origin';
            await writeFile(library, JSON.stringify(changed, null, 2) + '\n');
            external = { controlledVersionReplacement: true, oldVersion: current.id, newVersion: old.defaultVersionId };
        }
        else if (scenario.external === 'usage') {
            external = await start(process.execPath, [helper, library, record(initial).id], env).completion;
            if (external.status !== 0)
                throw Error('Actual core usage update failed');
        }
        else
            external = { configurationSwap: true, secondLibrary };
        const beforeBytes = await readFile(library), before = JSON.parse(beforeBytes);
        const beforeSecond = scenario.external === 'switch-library' ? await readFile(secondLibrary) : undefined;
        await writeFile(resolve(directory, 'external-complete.json'), JSON.stringify({ scenario, external, secondLibrary: scenario.external === 'switch-library' ? secondLibrary : undefined }));
        const native = await waitFor(resolve(directory, 'native-result.json'));
        const hostReceipt = await within(host.completion, 'native host exit');
        const finalBytes = await readFile(library), final = JSON.parse(finalBytes);
        const finalSecond = scenario.external === 'switch-library' ? await readFile(secondLibrary) : undefined;
        const sameDraft = actual => actual.text === native.freshReady.text && isDeepStrictEqual(actual.selections, native.freshReady.selections) && actual.dirty;
        const checks = {
            nativeComplete: native.completed && hostReceipt.status === 0,
            exactAttempts: native.attempts?.length === (scenario.conflict ? 1 : 2) && native.final.providerWrites.length === (scenario.conflict ? 1 : 2),
            noClipboard: native.final.copies.length === 0
        };
        if (scenario.conflict) {
            checks.savedFileExact = beforeBytes.equals(finalBytes);
            checks.draftAndSelectionExact = sameDraft(native.attempts[0].before) && sameDraft(native.final);
            checks.sameTextIncidentalRead = native.incidentalRead === native.initial && native.afterIncidentalRead.dirty;
            checks.actualUndoClean = native.afterUndo.text === native.initial && native.afterUndo.dirty === false;
            checks.freshNativeDraft = native.freshReady.dirty && native.freshReady.text.includes("FRESH-DRAFT-BODY");
            checks.visibleConflict = native.final.feedback.some(item => /changed|conflict|reload|different|deleted/i.test(item.message));
            if (beforeSecond)
                checks.secondFileExact = beforeSecond.equals(finalSecond) && secondInitial.equals(finalSecond);
            if (scenario.external === 'minor-controlled-timestamp')
                checks.incidentalReadHonest = native.incidentalRead.includes('NEXT-BODY') && sameDraft(native.afterIncidentalRead) && external.controlledTimestamp.bodyEqualLength;
        }
        else {
            checks.bothSavesClean = native.attempts.every(attempt => !attempt.after.dirty && attempt.receipt.resolved);
            checks.exactFinalBody = record(final).body === 'SECOND-DRAFT-BODY\n';
            checks.usagePreserved = record(final).usageCount === record(before).usageCount && record(final).useCount === record(before).useCount;
            checks.minorVersionRetained = record(final).defaultVersionId === record(initial).defaultVersionId && record(final).versions.length === record(initial).versions.length;
        }
        results.push({ id: scenario.id, checks, pass: Object.values(checks).every(Boolean), initial, ready, external, before, native, hostReceipt, final, secondInitial: secondInitial ? JSON.parse(secondInitial) : undefined, secondFinal: finalSecond ? JSON.parse(finalSecond) : undefined,
            hashes: { originalBundle: hash(original), before: hash(beforeBytes), final: hash(finalBytes), beforeSecond: beforeSecond ? hash(beforeSecond) : undefined, finalSecond: finalSecond ? hash(finalSecond) : undefined } });
        await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
    }
    report = { evidenceType: 'synthetic independent native authoring ownership', source, revision, results, passed: results.filter(result => result.pass).length, total: results.length };
}
catch (error) {
    report = { evidenceType: 'synthetic independent native authoring ownership', source, revision, incomplete: true, error: String(error.stack || error), results };
}
finally {
    for (const child of children)
        child.kill('SIGTERM');
    await pause(200);
    if (currentDirectory) {
        report.lastDiagnostics = {};
        for (const name of ['native-result.json', 'native-ready.json', 'feedback.jsonl', 'provider-writes.jsonl'])
            try {
                report.lastDiagnostics[name] = await readFile(resolve(currentDirectory, name), 'utf8');
            }
            catch { }
    }
    report.processDiagnostics = diagnostics;
    await rm(root, { recursive: true, force: true });
    report.profileRemoved = true;
    report.scripts = Object.fromEntries(await Promise.all(['rebind-run.mjs', 'rebind-probe.cjs', 'rebind-scenarios.json'].map(async (name) => [name, hash(await readFile(resolve(here, name)))])));
    report.artifacts = Object.fromEntries(await Promise.all(['bin/promptdeck.mjs', 'extensions/vscode/dist/extension.js', 'extensions/vscode/src/promptDocumentProvider.ts', 'src/core/library.ts'].map(async (name) => [name, hash(await readFile(resolve(source, name)))])));
    await writeFile(output, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ output, passed: report.passed, total: report.total, incomplete: report.incomplete, error: report.error }));
