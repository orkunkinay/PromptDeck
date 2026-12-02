import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, access, rm, unlink, readdir, lstat, stat, realpath } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [sourceArg, revision, output] = process.argv.slice(2);
if (!output)
    throw Error('Usage: run.mjs SOURCE REVISION OUTPUT');
const source = resolve(sourceArg), here = dirname(fileURLToPath(import.meta.url));
const binary = resolve(source, 'bin/promptdeck.mjs'), editor = resolve(here, 'editor.cjs'), observer = resolve(here, 'write-observer.cjs');
const scenarios = JSON.parse(await readFile(resolve(here, 'scenarios.json')));
const root = await mkdtemp('/tmp/pd046-i-'), results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
const pause = ms => new Promise(done => setTimeout(done, ms));
const exists = async (filename) => { try {
    await access(filename);
    return true;
}
catch {
    return false;
} };
const row = state => state?.prompts.find(prompt => prompt.command === '/independent-editor');
const readState = async (filename) => await exists(filename) ? JSON.parse(await readFile(filename, 'utf8')) : undefined;
const lines = async (filename) => await exists(filename) ? (await readFile(filename, 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse) : [];
async function waitFor(filename) {
    const deadline = Date.now() + 12000;
    while (!await exists(filename)) {
        if (Date.now() > deadline)
            throw Error('Non-GUI editor coordination timeout ' + filename);
        await pause(20);
    }
    return JSON.parse(await readFile(filename, 'utf8'));
}
async function files(directory) {
    const found = [];
    for (const name of await readdir(directory)) {
        const filename = resolve(directory, name), metadata = await lstat(filename);
        if (metadata.isSymbolicLink())
            continue;
        if (metadata.isDirectory())
            found.push(...await files(filename));
        else if (metadata.isFile())
            found.push(filename);
    }
    return found;
}
let running, report;
try {
    for (const [index, scenario] of scenarios.entries()) {
        const folder = resolve(root, String(index)), scratch = resolve(folder, 'scratch');
        await mkdir(scratch, { recursive: true, mode: 0o700 });
        const library = resolve(folder, 'library.json');
        const env = { ...process.env, PROMPTDECK_LIBRARY: library, TMPDIR: scratch, EDITOR: quote(process.execPath) + ' ' + quote(editor), VISUAL: '', PD046_CONTROL: folder, PD046_LIBRARY: library, PD046_WRITES: resolve(folder, 'writes.jsonl') };
        const cli = args => {
            const receipt = spawnSync(process.execPath, [binary, ...args, '--library', library], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 });
            if (receipt.error)
                throw receipt.error;
            return { args, status: receipt.status, signal: receipt.signal, stdout: receipt.stdout, stderr: receipt.stderr };
        };
        const startEdit = (control, fresh = false) => {
            let stdout = '', stderr = '';
            const child = spawn(process.execPath, ['--require', observer, binary, 'edit', '/independent-editor', '--edit', '--library', library], { env: { ...env, PD046_CONTROL: control, PD046_FRESH: fresh ? '1' : '0', PD046_WRITES: resolve(control, 'writes.jsonl') }, stdio: ['ignore', 'pipe', 'pipe'] });
            running = child;
            child.stdout.on('data', data => { stdout += data; });
            child.stderr.on('data', data => { stderr += data; });
            const completion = new Promise((done, reject) => { child.once('error', reject); child.once('close', (status, signal) => { running = null; done({ status, signal, stdout, stderr }); }); });
            return { child, completion };
        };
        const seed = cli(['add', '/independent-editor', '--content', 'BASE EXTERNAL BODY\n', '--title', 'External origin', '--alias', '/external-origin', '--tags', 'owned-editor', '--desc', 'Independent external editor']);
        if (seed.status !== 0)
            throw Error('Seed command failed');
        const initial = await readState(library);
        const editing = startEdit(folder), opened = await waitFor(resolve(folder, 'opened.json'));
        let external;
        if (scenario.external === 'remove')
            external = cli(['remove', '/independent-editor']);
        else if (scenario.external === 'controlled-replacement') {
            const current = await readState(library), old = row(current), replacementId = 'independent-replacement';
            const stamp = '2026-04-09T11:00:00.000Z';
            const replacement = { ...old, id: replacementId, title: 'Replacement origin', body: 'REPLACEMENT CURRENT BODY\n', defaultVersionId: 'v-replacement', versions: [...old.versions.map(version => ({ ...version, promptId: replacementId, isDefault: false })), { id: 'v-replacement', promptId: replacementId, label: 'Replacement current', content: 'REPLACEMENT CURRENT BODY\n', changelog: 'Controlled replacement fixture', createdAt: stamp, createdBy: 'local user', isDefault: true }] };
            current.prompts = current.prompts.map(prompt => prompt.id === old.id ? replacement : prompt);
            await writeFile(library, JSON.stringify(current, null, 2) + '\n');
            external = { controlledFixture: 'same-command different persisted ID', oldId: old.id, newId: replacement.id };
        }
        else if (scenario.external === 'unlink-library') {
            await unlink(library);
            external = { controlledFixture: 'unlink entire synthetic file after editor open' };
        }
        else {
            const current = await readState(library);
            Object.assign(row(current), { usageCount: 17, useCount: 13, lastUsedAt: '2026-12-02T12:00:00.000Z' });
            await writeFile(library, JSON.stringify(current, null, 2) + '\n');
            external = { controlledFixture: 'usage-only persisted fields', usageCount: 17, useCount: 13 };
        }
        const beforeReleaseBytes = await exists(library) ? await readFile(library) : undefined, beforeRelease = beforeReleaseBytes ? JSON.parse(beforeReleaseBytes) : undefined;
        await writeFile(resolve(folder, 'release'), 'one explicit editor exit\n');
        const receipt = await editing.completion, editorOutcome = await waitFor(resolve(folder, 'editor-outcome.json'));
        const afterBytes = await exists(library) ? await readFile(library) : undefined, after = afterBytes ? JSON.parse(afterBytes) : undefined;
        const retained = [];
        for (const filename of await files(folder)) {
            const content = await readFile(filename, 'utf8');
            if (content !== editorOutcome.edited)
                continue;
            const metadata = await stat(filename), parent = await stat(dirname(filename)), physical = await realpath(filename);
            retained.push({ filename, physical, content, fileMode: metadata.mode & 0o777, parentMode: parent.mode & 0o777, private: (metadata.mode & 0o077) === 0 || (parent.mode & 0o077) === 0, advertised: receipt.stderr.includes(filename) || receipt.stderr.includes(physical) });
        }
        const writes = await lines(resolve(folder, 'writes.jsonl'));
        const checks = { editorOpenedSavedDocument: opened.initial.includes('BASE EXTERNAL BODY'), editorSavedOnce: editorOutcome.action === 'save', noDraftContentInLogs: !receipt.stderr.includes('INDEPENDENT LOCAL DRAFT') && !receipt.stdout.includes('INDEPENDENT LOCAL DRAFT') };
        if (scenario.conflict) {
            checks.explicitConflict = receipt.status !== 0 && /changed|conflict|deleted|missing|no longer|no prompt|could not save/i.test(receipt.stderr);
            checks.exactSavedState = beforeReleaseBytes ? Boolean(afterBytes && beforeReleaseBytes.equals(afterBytes)) : afterBytes === undefined;
            checks.zeroSavedMutations = writes.filter(item => item.phase === 'committed').length === 0;
            checks.oneAdvertisedExactPrivateDraft = retained.length === 1 && retained[0].advertised && retained[0].private;
            if (scenario.external === 'remove')
                checks.competingRemovalCompleted = external.status === 0;
        }
        else {
            checks.ordinarySaveAcknowledged = receipt.status === 0 && receipt.stderr.includes('Updated /independent-editor');
            checks.exactSavedBody = row(after).body === 'INDEPENDENT LOCAL DRAFT\n';
            checks.usagePreserved = row(after).usageCount === 17 && row(after).useCount === 13;
            checks.oneSavedMutation = writes.filter(item => item.phase === 'committed').length === 1;
            checks.successDraftCleaned = retained.length === 0 && !await exists(opened.filename);
            checks.historyAndSettings = row(after).defaultVersionId === row(beforeRelease).defaultVersionId && row(after).versions.length === row(beforeRelease).versions.length && isDeepStrictEqual(beforeRelease.settings, after.settings);
        }
        let recovery;
        if (scenario.freshRecovery) {
            if (receipt.status !== 0) {
                const freshFolder = resolve(folder, 'fresh');
                await mkdir(freshFolder);
                const fresh = startEdit(freshFolder, true), freshOpened = await waitFor(resolve(freshFolder, 'opened.json'));
                await writeFile(resolve(freshFolder, 'release'), 'explicit fresh edit after rejection\n');
                const freshReceipt = await fresh.completion, freshOutcome = await waitFor(resolve(freshFolder, 'editor-outcome.json'));
                const final = await readState(library), retainedStillExact = retained.length === 1 && await exists(retained[0].filename) && (await readFile(retained[0].filename, 'utf8')) === editorOutcome.edited;
                recovery = { freshOpened, freshReceipt, freshOutcome, final, retainedStillExact, writes: await lines(resolve(freshFolder, 'writes.jsonl')) };
                checks.freshEditUsesReplacement = freshOpened.initial.includes('REPLACEMENT CURRENT BODY') && freshReceipt.status === 0 && row(final).id === 'independent-replacement' && row(final).body === 'EXPLICIT FRESH BODY\n';
                checks.recoveryRetainsHistory = row(final).defaultVersionId === row(beforeRelease).defaultVersionId && row(final).versions.length === row(beforeRelease).versions.length && isDeepStrictEqual(row(final).versions.filter(version => version.id !== row(final).defaultVersionId), row(beforeRelease).versions.filter(version => version.id !== row(beforeRelease).defaultVersionId));
                checks.originalRetainedDraftStillExact = retainedStillExact;
                checks.freshSuccessCleaned = !await exists(freshOpened.filename);
            }
            else {
                checks.freshEditUsesReplacement = false;
                checks.recoveryRetainsHistory = false;
                checks.originalRetainedDraftStillExact = false;
                checks.freshSuccessCleaned = false;
            }
        }
        results.push({ id: scenario.id, checks, pass: Object.values(checks).every(Boolean), seed, initial, opened, external, beforeRelease, receipt, editorOutcome, after, retained, writes, recovery, hashes: { beforeRelease: beforeReleaseBytes ? hash(beforeReleaseBytes) : undefined, after: afterBytes ? hash(afterBytes) : undefined } });
        await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
    }
    report = { evidenceType: 'synthetic actual built CLI with explicitly assigned held non-GUI EDITOR', source, revision, node: process.version, results, passed: results.filter(result => result.pass).length, total: results.length };
}
catch (error) {
    report = { evidenceType: 'synthetic actual built CLI with explicitly assigned held non-GUI EDITOR', source, revision, incomplete: true, error: String(error.stack || error), results };
}
finally {
    if (running)
        running.kill('SIGTERM');
    await rm(root, { recursive: true, force: true });
    report.temporaryFilesRemoved = true;
    report.scripts = Object.fromEntries(await Promise.all(['run.mjs', 'editor.cjs', 'write-observer.cjs', 'scenarios.json'].map(async (name) => [name, hash(await readFile(resolve(here, name)))])));
    report.artifacts = Object.fromEntries(await Promise.all(['bin/promptdeck.mjs', 'src/cli/run.ts', 'src/core/library.ts', 'src/core/fileStore.ts'].map(async (name) => [name, hash(await readFile(resolve(source, name)))])));
    await writeFile(output, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ output, passed: report.passed, total: report.total, incomplete: report.incomplete, error: report.error }));
