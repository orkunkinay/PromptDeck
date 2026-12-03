import assert from 'node:assert/strict';
import fs from 'node:fs';
import { glyphSliceCoverage } from './glyph-slice.mjs';
const run = fs.readFileSync(new URL('./run.mjs', import.meta.url), 'utf8');
const start = run.indexOf('function sliceVisible(sample) {');
const end = run.indexOf('async function choose(name)', start);
assert(start >= 0 && end > start);
const visible = Function('glyphSliceCoverage', 'return (' + run.slice(start, end).trim() + ')')(glyphSliceCoverage);
const rect = () => ({ left: 10, right: 20, top: 10, bottom: 20, hits: [true, true, true] });
const good = { start: 3, end: 16, text: 'lpha beta  ga',
  // Retain the observed old whitespace-rectangle counterexample; it is not a glyph.
  rects: [{ left: 100, right: 102, top: 10, bottom: 20, hits: [true, true, false] }],
  clip: { left: 0, right: 100, top: 0, bottom: 100 }, viewport: { width: 100, height: 100 },
  glyph: { method: 'non-whitespace-slice-v2', fullText: '  alpha beta  gamma ', start: 3, end: 16, text: 'lpha beta  ga',
    fragments: [{ start: 3, end: 7, text: 'lpha', rectStart: 0, rectCount: 1 },
      { start: 8, end: 12, text: 'beta', rectStart: 1, rectCount: 1 },
      { start: 14, end: 16, text: 'ga', rectStart: 2, rectCount: 1 }], rects: [rect(), rect(), rect()] } };
let count = 0;
assert(visible(good)); count++;
for (const alter of [
  s => s.glyph.fragments.pop(),
  s => s.glyph.fragments[0].start++,
  s => s.glyph.fragments[0].text = 'alpha',
  s => s.glyph.fragments[1].rectCount = 0,
  s => s.glyph.fragments[1].rectStart = 0,
  s => s.glyph.rects.pop(),
  s => s.glyph.start = 2,
  s => s.glyph.text = 'wrong',
  s => s.glyph.rects[0].hits[2] = false,
  s => s.glyph.rects[0].right = 102,
  s => s.glyph.rects[0].bottom = 102,
  s => s.glyph.rects[0].left = -2,
  s => s.glyph.rects[0].top = -2,
  s => s.glyph.rects[0].right = NaN,
  s => s.glyph.rects[0].hits.pop(),
  s => s.glyph.fragments = []
]) { const s = structuredClone(good); alter(s); assert(!visible(s)); count++; }
console.log(JSON.stringify({ kind: 'Pure versioned glyph-slice coverage and existing clipping controls', passed: count, total: count, browserLaunches: 0, productRuntimeExecutions: 0 }));
