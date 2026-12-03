import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { navigationFixtures } from '../manager-fixture-preflight-v1/fixtures.mjs';
import { verifyRelease, sha } from './preflight.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from './launch-budget.mjs';
import { expectedStoredPrompts, assertNativeSetup } from './fixture-identity.mjs';
const [mode, output] = process.argv.slice(2);
if (!output)
    throw Error('--protocol-only|RELEASE_JSON NEW_OUTPUT required');
const here = path.dirname(fileURLToPath(import.meta.url)),
    bytes = await fs.readFile(path.join(here, 'protocol.json')),
    protocol = JSON.parse(bytes),
    fixtures = navigationFixtures(protocol);
assert.equal(protocol.cases.length, 4);
assert.equal(protocol.viewport.width, 320);
assert.deepEqual(protocol.stores, ['prompts', 'meta']);
assert.equal(protocol.seedMarker, 'seeded');
assert.equal(protocol.pending.maxRequests, 4096);
assert.equal(protocol.pending.maxDurationMs, 2000);
assert(protocol.limits.caseMs <= 30000 && protocol.limits.overallMs <= 120000);
assert.equal(new Set(fixtures.map(p => p.id)).size, fixtures.length);
assert.equal(new Set(fixtures.flatMap(p => [p.command, ...p.aliases])).size, fixtures.length);
for (const p of fixtures) {
    assert(p.id && p.title && /^\/[a-z0-9_-]+$/.test(p.command));
    assert(Array.isArray(p.aliases) && Array.isArray(p.tags) && Array.isArray(p.variants));
    assert.equal(typeof p.description, 'string');
    assert.equal(p.body, p.versions[0].content);
    assert.equal(p.defaultVersionId, p.versions[0].id);
    assert.equal(p.versions[0].promptId, p.id);
    assert.equal(p.versions[0].createdBy, 'local user');
    assert.equal(typeof p.versions[0].changelog, 'string');
    assert.equal(typeof p.usageCount, 'number');
}
const stored = expectedStoredPrompts(fixtures),
    native = {
    version: 20,
    stores: ['meta', 'prompts'],
    meta: [{ key: 'seeded', value: true }],
    prompts: stored
};
assertNativeSetup(native, fixtures);
assertNativeSetup({ ...native, prompts: [] }, []);
assert.throws(() => assertNativeSetup({ ...native, prompts: stored.map((p, i) => i ? p : { ...p, commandTokens: [] }) }, fixtures));
assert.throws(() => assertNativeSetup({
    ...native,
    meta: [{ key: 'seeded', value: false }],
    prompts: []
}, []));
assert.throws(() => assertNativeSetup({ ...native, prompts: stored.map((p, i) => i ? p : { ...p, title: 'wrong same-count record' }) }, fixtures));
assert.equal(remainingLaunchBudget({
    now: 0,
    caseDeadlineAt: 30000,
    overallDeadlineAt: 120000
}), 15000);
assert.equal(remainingLaunchBudget({
    now: 119900,
    caseDeadlineAt: 130000,
    overallDeadlineAt: 120000
}), 100);
assert.equal(remainingLaunchBudget({
    now: 30001,
    caseDeadlineAt: 30000,
    overallDeadlineAt: 120000
}), 0);
const launchChecks = [];
for (const reason of ['clock', 'case-flag', 'overall-flag']) {
    const order = [],
        record = {},
        context = { on(event, listener) {
            assert.equal(event, 'close');
            order.push('registered');
            this.listener = listener;
        } };
    await assert.rejects(registerAndCheckLaunch(context, record, {
        now: () => reason === 'clock' ? 101 : 50,
        caseDeadlineAt: 100,
        overallDeadlineAt: 200,
        caseExpired: () => reason === 'case-flag',
        overallExpired: () => reason === 'overall-flag'
    }, async () => {
        order.push('closed');
        context.listener();
    }), /Deadline expired/);
    assert.deepEqual(order, ['registered', 'closed']);
    assert.equal(record.closeEvent, true);
    assert.equal(record.expiredDuringLaunch, true);
    launchChecks.push(reason + ' late launch closed after listener registration');
}
const liveOrder = [];
await registerAndCheckLaunch({ on() {
        liveOrder.push('registered');
    } }, {}, {
    now: () => 50,
    caseDeadlineAt: 100,
    overallDeadlineAt: 200,
    caseExpired: () => false,
    overallExpired: () => false
}, async () => {
    liveOrder.push('unexpected close');
});
assert.deepEqual(liveOrder, ['registered']);
const files = ['run.mjs', 'native-observer.mjs', 'preflight.mjs', 'offline.mjs', 'launch-budget.mjs', 'fixture-identity.mjs'];
for (const name of files)
    execFileSync(process.execPath, ['--check', path.join(here, name)]);
const receipt = {
    kind: 'offline-popup-protocol-fixture-and-syntax-preflight',
    browserLaunches: 0,
    productRuntimeExecutions: 0,
    fixtureCount: fixtures.length,
    caseCount: protocol.cases.length,
    protocolSha256: sha(bytes),
    fixtureSha256: sha(Buffer.from(JSON.stringify(fixtures))),
    files: Object.fromEntries(await Promise.all(files.map(async (name) => [name, sha(await fs.readFile(path.join(here, name)))]))),
    nativeGateRuntimeStatus: 'unattempted; explicit release still required',
    launchChecks,
    storedFixtureControls: 'Exact full records/index and empty seed passed; wrong cache, same-count wrong identity and false seed rejected'
};
if (mode !== '--protocol-only')
    receipt.release = await verifyRelease(JSON.parse(await fs.readFile(mode)));
const handle = await fs.open(output, 'wx', 0o600);
await handle.writeFile(JSON.stringify(receipt, null, 2) + '\n');
await handle.close();
console.log(JSON.stringify(receipt, null, 2));
