import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { mkdtemp, readFile, writeFile, symlink, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { fixture } from './fixture.mjs';
const [sourceArg, revision] = process.argv.slice(2);
const source = resolve(sourceArg), temporary = await mkdtemp(resolve(tmpdir(), 'pd032-activity-'));
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
for (const key of ['window', 'document', 'HTMLElement', 'Event', 'MouseEvent']) globalThis[key] = dom.window[key];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.pd032Calls = [];
await symlink(resolve(process.cwd(), 'node_modules'), resolve(temporary, 'node_modules'));
try {
  await build({ entryPoints: [resolve(source, 'src/options/VersionRail.tsx')], bundle: true, format: 'esm', platform: 'node',
    outfile: resolve(temporary, 'rail.mjs'), external: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'lucide-react'],
    plugins: [{ name: 'count-real-diff-only', setup(api) {
      api.onLoad({ filter: /versionService\.ts$/ }, async ({ path }) => {
        const original = await readFile(path, 'utf8');
        if (!original.includes('export function diffLines(')) throw Error('Observer source boundary changed');
        return { contents: original.replace('export function diffLines(', 'function pd032ActualDiffLines(') +
          '\nexport function diffLines(left, right) { globalThis.pd032Calls.push([left,right]); return pd032ActualDiffLines(left,right); }', loader: 'ts' };
      });
    } }] });
  const React = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { act } = await import('react-dom/test-utils');
  const { VersionRail } = await import(pathToFileURL(resolve(temporary, 'rail.mjs')).href);
  const root = createRoot(document.getElementById('root'));
  let prompt = fixture(100), proposal;
  const results = [];
  const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const rows = () => [...document.querySelector('[aria-label="Version diff"]').children].map(row => row.textContent);
  async function render(name, next = prompt) {
    prompt = next;
    const before = globalThis.pd032Calls.length;
    await act(async () => root.render(React.createElement(VersionRail, { prompt, onDraftChange: next => { proposal = next; } })));
    results.push({ name, callCount: globalThis.pd032Calls.length - before,
      calledPairs: globalThis.pd032Calls.slice(before).map(hash), rowsSha256: hash(rows()), rows: rows(),
      left: document.querySelector('[aria-label="Left version"]').value,
      right: document.querySelector('[aria-label="Right version"]').value });
  }
  await render('initial-unequal');
  await render('same-reference-parent-render');
  await render('usage-only-new-object', { ...prompt, usageCount: 1 });
  await render('label-only-new-object', { ...prompt, versions: prompt.versions.map(v => ({ ...v, label: v.label + ' label' })) });
  await render('same-id-minor-content', { ...prompt, versions: prompt.versions.map(v => v.id === 'v2' ? { ...v, content: v.content + '\nMinor append' } : v) });
  for (const [name, value] of [['right-equal-v1', 'v1'], ['right-back-v2', 'v2']]) {
    const before = globalThis.pd032Calls.length;
    await act(async () => {
      const select = document.querySelector('[aria-label="Right version"]');
      select.value = value; select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    results.push({ name, callCount: globalThis.pd032Calls.length - before, rowsSha256: hash(rows()), rows: rows() });
  }
  await act(async () => document.querySelector('[aria-label="Set v1 as default version"]').click());
  await render('rail-default-proposal', proposal);
  await act(async () => document.querySelector('[aria-label="Restore v1 as latest version"]').click());
  await render('rail-restore-proposal', proposal);
  globalThis.confirm = () => true;
  await act(async () => document.querySelector('[aria-label="Delete v2"]').click());
  await render('rail-delete-proposal', proposal);
  await act(async () => root.unmount());
  console.log(JSON.stringify({ evidenceType: 'synthetic-instrumented-component-count-not-production-timing', revision, results }, null, 2));
} finally { await rm(temporary, { recursive: true, force: true }); dom.window.close(); }
