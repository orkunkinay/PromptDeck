import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [releasePath, output, parent] = process.argv.slice(2);
if (!releasePath || !output || !parent) throw Error('EXACT_RELEASE NEW_RAW OWNED_PARENT required');
const release = JSON.parse(await fs.readFile(releasePath));
const digest = createHash('sha256');
const executablePath = chromium.executablePath();
for await (const bytes of createReadStream(executablePath)) digest.update(bytes);
if (release.runtimeAuthorized !== true || release.chromiumSha256 !== digest.digest('hex')) {
  throw Error('Exact released Chromium required');
}
const root = await fs.realpath(parent);
if (!path.basename(root).startsWith('promptdeck-owned-') || (await fs.readdir(root)).length) {
  throw Error('Fresh supervisor-owned directory required');
}
const record = { kind: 'Neutral Chromium visibility of fixed and clipped notices', ownedProfile: path.join(root, 'visibility-neutral'),
  widerViewport: { width: 1280, height: 900 }, blockedRequests: [] };
const serialize = () => JSON.stringify(record, null, 2) + '\n';
await fs.writeFile(output, serialize(), { flag: 'wx', mode: 0o600 });

let context;
try {
  context = await chromium.launchPersistentContext(record.ownedProfile, {
    executablePath, headless: true, viewport: record.widerViewport, permissions: [], timeout: 15000,
    args: ['--disable-extensions']
  });
  context.on('close', () => { record.closeEvent = true; });
  await context.route('**/*', route => { record.blockedRequests.push(route.request().url()); return route.abort(); });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.setContent(`<!doctype html><title>Owned notice visibility calibration</title>
    <style>
      body { margin: 0; font: 18px Arial, sans-serif; }
      .pane { position: absolute; overflow: hidden; width: 300px; height: 200px; }
      p { margin: 0; white-space: nowrap; color: black; background: white; }
      #free { position: fixed; left: 800px; top: 50px; }
      #in-flow { margin-left: 220px; margin-top: 90px; }
      #contained-pane { top: 240px; transform: translateZ(0); }
      #contained { position: fixed; left: 220px; top: 20px; }
      #covered { position: fixed; left: 800px; top: 280px; }
      #cover { position: fixed; left: 790px; top: 274px; width: 400px; height: 50px;
               z-index: 2; background: #222; }
    </style>
    <main class="pane" id="ordinary-pane">
      <p id="free">Viewport-fixed text escapes an ordinary scroll clip.</p>
      <p id="in-flow">An ordinary contained line is clipped by its own pane.</p>
    </main>
    <section class="pane" id="contained-pane">
      <p id="contained">A transformed ancestor contains and clips this fixed line.</p>
    </section>
    <p id="covered">This line is hidden behind a separate overlay.</p><div id="cover"></div>`);
  record.samples = await page.evaluate(() => ['free', 'in-flow', 'contained', 'covered'].map(id => {
    const target = document.getElementById(id);
    const range = document.createRange();
    range.selectNodeContents(target);
    const lines = [...range.getClientRects()].map(rect => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }));
    const points = lines.flatMap(line => [0.08, 0.5, 0.92].map(fraction => {
      const x = line.left + (line.right - line.left) * fraction;
      const y = (line.top + line.bottom) / 2;
      const top = document.elementFromPoint(x, y);
      return { x, y, owner: top?.id || null, targetOwnsHit: top === target || target.contains(top) };
    }));
    return { id, lines, points, computedPosition: getComputedStyle(target).position,
      parentClipRight: target.parentElement.getBoundingClientRect().right };
  }));
  const [free, flow, contained, covered] = record.samples;
  record.checks = {
    fixedEscapesUnrelatedOverflow: free.computedPosition === 'fixed' && free.lines[0].left > free.parentClipRight && free.points.every(p => p.targetOwnsHit),
    ordinaryFlowClipped: flow.points.some(p => p.targetOwnsHit) && flow.points.some(p => !p.targetOwnsHit),
    fixedContainingBlockClipped: contained.computedPosition === 'fixed' && contained.points.some(p => p.targetOwnsHit) && contained.points.some(p => !p.targetOwnsHit),
    unrelatedOverlayUnownsHits: covered.points.every(p => !p.targetOwnsHit && p.owner === 'cover'),
    noExternalRequests: record.blockedRequests.length === 0
  };
  record.outcome = Object.values(record.checks).every(Boolean) ? 'neutral-visibility-qualified' : 'neutral-visibility-unqualified';
} catch (error) {
  record.failure = String(error);
} finally {
  try {
    if (context) await context.close();
    if (record.closeEvent && context?.pages().length === 0) {
      await fs.rm(record.ownedProfile, { recursive: true, force: true });
      record.profileRemoved = true;
    }
  } catch (error) {
    record.cleanupError = String(error);
  }
  await fs.writeFile(output, serialize());
}
