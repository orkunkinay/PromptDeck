import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { navigationFixtures } from '../manager-fixture-preflight-v1/fixtures.mjs';
import { installObservers, guardPreflight, send, settle } from '../dirty-saved-new-discovery-v1/helpers.mjs';
import { verifyRelease, sha } from './preflight.mjs';
import { installPopupNativeObserver, nativeSnapshot, startBlocker } from './native-observer.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from './launch-budget.mjs';
import { assertNativeSetup } from './fixture-identity.mjs';
const [releasePath, output] = process.argv.slice(2);
if (!output)
    throw Error('RELEASE_JSON NEW_OUTPUT_JSON required');
const release = await verifyRelease(JSON.parse(await fs.readFile(releasePath))),
    protocolBytes = await fs.readFile(new URL('./protocol.json', import.meta.url)),
    protocol = JSON.parse(protocolBytes),
    fixtures = navigationFixtures(protocol);
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pd091-popup-'));
const report = {
    release,
    kind: protocol.kind,
    protocolSha256: sha(protocolBytes),
    runnerSha256: sha(await fs.readFile(new URL(import.meta.url))),
    nativeObserverSha256: sha(await fs.readFile(new URL('./native-observer.mjs', import.meta.url))),
    fixtures,
    launchBudgetHelperSha256: sha(await fs.readFile(new URL('./launch-budget.mjs', import.meta.url))),
    fixtureIdentityHelperSha256: sha(await fs.readFile(new URL('./fixture-identity.mjs', import.meta.url))),
    preflightHelperSha256: sha(await fs.readFile(new URL('./preflight.mjs', import.meta.url))),
    fixtureGeneratorSha256: sha(await fs.readFile(new URL('../manager-fixture-preflight-v1/fixtures.mjs', import.meta.url))),
    guardHelperSha256: sha(await fs.readFile(new URL('../dirty-saved-new-discovery-v1/helpers.mjs', import.meta.url))),
    results: [],
    cleanup: {}
};
let context,
    current,
    deadline = false;
const overallDeadlineAt = Date.now() + protocol.limits.overallMs;
const overall = setTimeout(() => {
    deadline = true;
    void context?.close().catch(() => {
    });
}, protocol.limits.overallMs);
async function save() {
    const text = JSON.stringify(report, null, 2) + '\n';
    if (Buffer.byteLength(text) > protocol.limits.rawBytes)
        throw Error('Raw receipt cap exceeded');
    await fs.writeFile(output, text);
}
async function closeOwned() {
    if (!context)
        return;
    const owned = context;
    let timer;
    try {
        await Promise.race([owned.close(), new Promise((_, reject) => {
                timer = setTimeout(() => reject(Error('Owned closure cap exceeded')), protocol.limits.closureMs);
            })]);
        if (owned.pages().length)
            throw Error('Owned pages remain');
        context = undefined;
        current.closed = true;
    }
    finally {
        clearTimeout(timer);
    }
}
async function popupSnapshot(page, label, { deferArtifacts = false } = {}) {
    await settle(page);
    const cdp = await context.newCDPSession(page);
    const ax = await cdp.send('Accessibility.getFullAXTree');
    await cdp.detach();
    const state = await page.evaluate(() => {
        const button = document.querySelector('[aria-label="Open manager"]'),
            rect = e => {
            const b = e.getBoundingClientRect();
            return {
                x: b.x,
                y: b.y,
                width: b.width,
                height: b.height
            };
        },
            b = button?.getBoundingClientRect(),
            hit = b ? document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) : null;
        return {
            capturedAt: Date.now(),
            text: document.body.innerText,
            headings: [...document.querySelectorAll('h1')].map(e => e.textContent),
            rows: [...document.querySelectorAll('strong')].map(e => ({
                title: e.textContent,
                command: e.nextElementSibling?.textContent,
                rect: rect(e.parentElement)
            })),
            live: [...document.querySelectorAll('[role="status"],[role="alert"],[aria-live]')].map(e => ({
                role: e.getAttribute('role'),
                live: e.getAttribute('aria-live'),
                text: e.textContent,
                rect: rect(e)
            })),
            geometry: {
                viewportWidth: innerWidth,
                scrollWidth: document.documentElement.scrollWidth,
                clientWidth: document.documentElement.clientWidth
            },
            manager: button ? {
                name: button.getAttribute('aria-label'),
                disabled: button.disabled,
                rect: rect(button),
                centerHit: Boolean(hit && (hit === button || button.contains(hit)))
            } : null,
            native: structuredClone(window.popupNative),
            guard: { intact: observerGuard.intact(), calls: [...observerGuard.calls] },
            runtime: structuredClone(observerReceipts)
        };
    });
    state.ax = ax.nodes.filter(n => !n.ignored).map(n => ({ role: n.role?.value, name: n.name?.value }));
    state.label = label;
    current.states.push(state);
    if (deferArtifacts) {
        state.screenshotOmitted = 'Pending DOM/AX/status retained; screenshot and file I/O omitted before genuine release';
        return state;
    }
    const image = output.replace(/\.json$/, '') + '-' + current.id + '-' + label + '.png';
    await page.screenshot({ path: image });
    state.screenshot = image;
    await save();
    return state;
}
try {
    for (const id of protocol.cases) {
        if (deadline || Date.now() >= overallDeadlineAt)
            throw Error('Overall cap reached');
        current = {
            id,
            states: [],
            errors: [],
            dialogs: [],
            blockedRequests: []
        };
        report.results.push(current);
        const record = current;
        const caseDeadlineAt = Date.now() + protocol.limits.caseMs;
        record.caseDeadlineAt = caseDeadlineAt;
        record.overallDeadlineAt = overallDeadlineAt;
        const caseTimer = setTimeout(() => {
            record.caseDeadline = true;
            void context?.close().catch(() => {
            });
        }, protocol.limits.caseMs);
        try {
            record.launchBudgetMs = remainingLaunchBudget({
                now: Date.now(),
                caseDeadlineAt,
                overallDeadlineAt
            });
            if (record.launchBudgetMs <= 0)
                throw Error('No remaining browser launch budget');
            context = await chromium.launchPersistentContext(path.join(temporary, id), {
                headless: true,
                executablePath: release.executable,
                timeout: record.launchBudgetMs,
                permissions: [],
                viewport: protocol.viewport,
                args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`]
            });
            await registerAndCheckLaunch(context, record, {
                now: Date.now,
                caseDeadlineAt,
                overallDeadlineAt,
                caseExpired: () => Boolean(record.caseDeadline),
                overallExpired: () => deadline
            }, closeOwned);
            record.browser = context.browser()?.version();
            await installObservers(context);
            const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 }),
                origin = 'chrome-extension://' + new URL(worker.url()).host;
            await context.route('**/*', route => {
                if (route.request().url().startsWith(origin + '/'))
                    return route.continue();
                record.blockedRequests.push(route.request().url());
                return route.abort();
            });
            const prep = await context.newPage();
            prep.setDefaultTimeout(5000);
            await prep.goto(origin + '/' + release.optionsPage);
            await prep.getByLabel('Prompt title', { exact: true }).waitFor();
            record.prepGuard = await guardPreflight(prep);
            await send(prep, { type: 'PROMPTS_LIST' });
            await send(prep, { type: 'PROMPTS_REPLACE_ALL', prompts: id === 'completed-empty-seeded' ? [] : fixtures });
            const settings = await send(prep, { type: 'SETTINGS_GET' });
            await send(prep, { type: 'SETTINGS_SAVE', settings: {
                    ...settings,
                    trigger: protocol.configuredTrigger,
                    telemetryEnabled: false
                } });
            await prep.waitForTimeout(150);
            record.before = await nativeSnapshot(prep);
            assertNativeSetup(record.before, id === 'completed-empty-seeded' ? [] : fixtures, protocol.seedMarker);
            record.exactSetupIdentityVerified = true;
            const popup = await context.newPage();
            popup.setDefaultTimeout(5000);
            popup.on('pageerror', e => record.errors.push(String(e)));
            popup.on('dialog', async (d) => {
                record.dialogs.push({
                    type: d.type(),
                    message: d.message(),
                    policy: 'dismiss'
                });
                await d.dismiss();
            });
            const failureVersion = id === 'popup-only-native-version-error' ? record.before.version - 1 : null;
            if (failureVersion !== null && failureVersion < 1)
                throw Error('No valid lower native version; fixture stopped');
            await popup.addInitScript(installPopupNativeObserver, { failureVersion });
            if (id === 'popup-only-native-version-error')
                await prep.close();
            if (id === 'bounded-native-pending')
                record.blockerStart = await startBlocker(prep, protocol.pending, fixtures[0].id);
            await popup.goto(origin + '/' + release.popupPage);
            await popup.getByRole('heading', { name: 'PromptDeck', exact: true }).waitFor();
            record.popupGuard = await guardPreflight(popup);
            if (id === 'bounded-native-pending') {
                const pending = await popupSnapshot(popup, 'pending', { deferArtifacts: true });
                const queued = pending.native.reads.find(r => r.store === 'meta' && r.method === 'get' && !r.terminal);
                const tx = queued && pending.native.transactions.find(t => t.id === queued.transaction);
                const queuedNativeRead = Boolean(queued && tx?.mode === 'readwrite' && protocol.stores.every(s => tx.stores.includes(s)) && !tx.complete);
                record.blockerAtObservation = await prep.evaluate(releaseEligible => {
                    const before = { ...popupBlocker };
                    if (releaseEligible && before.active && !before.releaseRequested) {
                        popupBlocker.releaseRequested = true;
                        popupBlocker.releaseRequestedAt = Date.now();
                    }
                    return before;
                }, queuedNativeRead);
                record.pendingGateProved = Boolean(queuedNativeRead && record.blockerAtObservation.active && !record.blockerAtObservation.releaseRequested);
                if (!record.pendingGateProved) {
                    record.stopped = 'Bounded real blocker did not prove a queued popup request; pending classification inconclusive';
                    await closeOwned();
                    continue;
                }
                await prep.waitForFunction(() => !popupBlocker.active, {}, { timeout: protocol.pending.releaseWaitMs });
                record.blockerAfter = await prep.evaluate(() => ({ ...popupBlocker }));
                if (record.blockerAfter.stopReason !== 'observer-release' || !record.blockerAfter.completeAt)
                    throw Error('Blocker did not genuinely complete after observer release');
            }
            if (id === 'popup-only-native-version-error')
                await popup.waitForFunction(() => popupNative.opens.some(o => o.failure?.name === 'VersionError'));
            else
                await popup.waitForFunction(() => popupNative.reads.some(r => r.store === 'prompts' && r.terminal && popupNative.transactions.find(t => t.id === r.transaction)?.complete));
            const final = await popupSnapshot(popup, id === 'popup-only-native-version-error' ? 'actual-version-error' : 'read-complete');
            record.completedPromptReads = final.native.reads.filter(r => r.store === 'prompts' && r.terminal);
            record.popupTask = {
                titlesAndCommands: fixtures.every(p => final.rows.some(r => r.title === p.title && r.command === p.command)),
                openManagerUsable: Boolean(final.manager && !final.manager.disabled && final.manager.centerHit),
                explicitStatusTexts: final.live.map(s => s.text)
            };
            if (id === 'popup-only-native-version-error') {
                const next = context.waitForEvent('page', { timeout: 5000 });
                await popup.getByRole('button', { name: 'Open manager', exact: true }).click();
                const manager = await next;
                manager.setDefaultTimeout(5000);
                await manager.setViewportSize({ width: 1280, height: 900 });
                await manager.getByLabel('Prompt title', { exact: true }).waitFor();
                record.recoveryGuard = await guardPreflight(manager);
                record.managerRecords = await send(manager, { type: 'PROMPTS_LIST' });
                record.managerText = await manager.locator('body').innerText();
                record.after = await nativeSnapshot(manager);
                record.managerRecovered = equal([...record.managerRecords].sort((a, b) => a.id.localeCompare(b.id)), [...fixtures].sort((a, b) => a.id.localeCompare(b.id))) && fixtures.every(p => record.managerText.includes(p.title) && record.managerText.includes(p.command));
            }
            else
                record.after = await nativeSnapshot(prep);
            record.durableUnchanged = equal(record.before, record.after);
            record.guardsIntact = record.states.every(s => s.guard.intact && !s.guard.calls.length);
            record.fixtureGatesComplete = true;
        }
        catch (error) {
            record.failure = String(error.stack ?? error);
            await save();
        }
        finally {
            clearTimeout(caseTimer);
            await closeOwned();
            await save();
        }
    }
}
catch (error) {
    report.observerFailure = String(error.stack ?? error);
}
finally {
    clearTimeout(overall);
    try {
        await closeOwned();
    }
    catch (error) {
        report.cleanup.error = String(error);
    }
    if (!context) {
        await fs.rm(temporary, { recursive: true, force: true });
        report.cleanup.ownedProfilesRemoved = true;
    }
    await save();
}
console.log(JSON.stringify({
    cases: report.results.map(r => ({
        id: r.id,
        pendingGateProved: r.pendingGateProved,
        stopped: r.stopped,
        fixtureGatesComplete: r.fixtureGatesComplete,
        popupTask: r.popupTask,
        managerRecovered: r.managerRecovered,
        durableUnchanged: r.durableUnchanged,
        failure: r.failure,
        closed: r.closed
    })),
    observerFailure: report.observerFailure,
    cleanup: report.cleanup
}, null, 2));
