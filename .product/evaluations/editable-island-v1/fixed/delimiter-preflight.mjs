import { chromium } from 'playwright-core';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const [output] = process.argv.slice(2);
const fixtureBytes = await readFile(resolve(here, 'scenarios.json'));
const fixture = JSON.parse(fixtureBytes).cases.find(entry => entry.id === 'command-after-locked-neighbor');
const browser = await chromium.launch({ headless: true, executablePath: chromium.executablePath() });
const report = {
  evidenceType: 'synthetic headless host-only native typing delimiter preflight',
  productBundleLoaded: false,
  scenarioSha256: createHash('sha256').update(fixtureBytes).digest('hex'),
  runnerSha256: createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex')
};
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><div id="root" contenteditable="true" tabindex="0">' + fixture.html + '</div>');
  await page.evaluate(() => {
    window.clipboardCalls = [];
    const blocked = async () => { window.clipboardCalls.push('navigator'); throw Error('Clipboard blocked'); };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      read: blocked, readText: blocked, write: blocked, writeText: blocked
    } });
    const original = document.execCommand.bind(document);
    document.execCommand = (name, ...args) => {
      if (/copy|cut|paste/i.test(name)) { window.clipboardCalls.push(name); return false; }
      return original(name, ...args);
    };
    for (const name of ['copy', 'cut', 'paste']) window.addEventListener(name, event => {
      window.clipboardCalls.push(name);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    const target = document.getElementById('target');
    target.focus();
    const range = document.createRange();
    range.selectNodeContents(target);
    range.collapse(false);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    window.nativeInputs = [];
    document.addEventListener('input', event => window.nativeInputs.push({
      data: event.data, trusted: event.isTrusted, target: event.target.id
    }), true);
  });
  report.prepared = await page.locator('#root').textContent();
  await page.keyboard.type(';;alpha');
  report.afterNativeTyping = await page.locator('#root').textContent();
  report.nativeInputs = await page.evaluate(() => window.nativeInputs);
  report.clipboardCalls = await page.evaluate(() => window.clipboardCalls);
  report.expected = 'lead LOCKED_NEIGHBOR suffix:;;alpha';
  report.pass = report.afterNativeTyping === report.expected &&
    report.nativeInputs.length === 7 && report.nativeInputs.every(entry => entry.trusted) &&
    report.clipboardCalls.length === 0;
} finally {
  await browser.close();
  report.browserClosed = true;
}
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report));
