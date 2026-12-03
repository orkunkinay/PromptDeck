import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { installNeutralGlyphFixture } from './neutral-glyph-fixture-v2.mjs';
import { sampleNotice, noticeVisible } from './visibility-v2.mjs';
import { sampleNotice as originalSample, noticeVisible as originalVisible } from '../settings-only-backup-restore-v1/transport/visibility.mjs';

const [releasePath, output, parent] = process.argv.slice(2);
if (!releasePath || !output || !parent) throw Error('EXACT_RELEASE NEW_RAW OWNED_PARENT required');
const release = JSON.parse(await fs.readFile(releasePath));
const freeze = JSON.parse(await fs.readFile(new URL('./freeze-neutral-v2.json', import.meta.url)));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
if (release.kind !== 'One neutral O108 glyph visibility calibration' || release.runtimeAuthorized !== true ||
    !/^[a-f0-9]{40}$/.test(release.freezeRevision) || release.limits.outerMs !== 45000 ||
    JSON.stringify(release.observerHashes) !== JSON.stringify(freeze.fileHashes)) throw Error('Exact neutral release required');
for (const [file, hash] of Object.entries(freeze.fileHashes)) {
  const committed = execFileSync('git', ['show', release.freezeRevision + ':' + file], { timeout: 5000 });
  if (sha(committed) !== hash || sha(await fs.readFile(file)) !== hash) throw Error('Frozen neutral source mismatch: ' + file);
}
const executablePath = chromium.executablePath();
const digest = createHash('sha256');
for await (const bytes of createReadStream(executablePath)) digest.update(bytes);
if (release.chromiumSha256 !== digest.digest('hex')) throw Error('Exact neutral Chromium required');

const root = await fs.realpath(parent);
if (!path.basename(root).startsWith('promptdeck-owned-') || (await fs.readdir(root)).length) {
  throw Error('Fresh supervisor-owned directory required');
}
const record = {
  kind: release.kind, release,
  ownedProfile: path.join(root, 'o108-neutral-glyphs'), blockedRequests: [],
  viewport: { width: 390, height: 600 }
};
const serialize = () => JSON.stringify(record, null, 2) + '\n';
await fs.writeFile(output, serialize(), { flag: 'wx', mode: 0o600 });

let context;
try {
  context = await chromium.launchPersistentContext(record.ownedProfile, {
    executablePath, headless: true, viewport: record.viewport, permissions: [], timeout: 15000,
    args: ['--disable-extensions']
  });
  context.on('close', () => { record.closeEvent = true; });
  await context.route('**/*', route => {
    record.blockedRequests.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  record.samples = [];
  for (const facts of await page.evaluate(installNeutralGlyphFixture)) {
    const target = page.locator('#' + facts.id);
    const original = await target.evaluate(originalSample);
    const calibrated = await target.evaluate(sampleNotice);
    const glyphMisses = calibrated.hitSamples.filter(point => !point.targetOwnsHit);
    record.samples.push({
      facts, original, calibrated,
      originalVisible: originalVisible(original), calibratedVisible: noticeVisible(calibrated),
      glyphMisses
    });
  }
  const [space, clipped, covered] = record.samples;
  const spaceMisses = space.original.hitSamples.filter(point => !point.targetOwnsHit);
  record.checks = {
    exactText: record.samples.every(row => row.facts.text === 'ALPHA BETA GAMMA' &&
      row.original.text === row.facts.text && row.calibrated.text === row.facts.text),
    whitespaceOnlyOriginalFailure: space.originalVisible === false && spaceMisses.length > 0 &&
      spaceMisses.every(point => point.x > space.facts.clipRight && space.facts.spaceRects.some(rect =>
        point.x > rect.left && point.x < rect.right && point.y > rect.top && point.y < rect.bottom)),
    completeVisibleTextAccepted: space.calibratedVisible === true && space.glyphMisses.length === 0,
    realTextClippingRejected: clipped.originalVisible === false && clipped.calibratedVisible === false &&
      clipped.facts.clipRight === space.facts.clipRight && clipped.facts.realGlyphShift === 12 &&
      clipped.glyphMisses.some(point => point.x > clipped.facts.clipRight &&
        point.x < clipped.facts.originalGlyphRight + clipped.facts.realGlyphShift),
    overlayRejected: covered.originalVisible === false && covered.calibratedVisible === false &&
      covered.glyphMisses.length > 0 && covered.glyphMisses.every(point => point.top?.id === 'owned-overlay'),
    noRequests: record.blockedRequests.length === 0
  };
  const file = output.replace(/\.json$/, '-glyphs.png');
  record.screenshot = { file, sha256: sha(await page.screenshot({ path: file })) };
  record.outcome = Object.values(record.checks).every(Boolean) ? 'glyph-visibility-qualified' : 'glyph-visibility-unqualified';
} catch (error) {
  record.failure = String(error.stack ?? error);
} finally {
  try {
    if (context) await context.close();
    if (record.closeEvent && context.pages().length === 0) {
      await fs.rm(record.ownedProfile, { recursive: true, force: true });
      record.profileRemoved = true;
    }
  } catch (error) {
    record.cleanupError = String(error);
  }
  await fs.writeFile(output, serialize());
}
