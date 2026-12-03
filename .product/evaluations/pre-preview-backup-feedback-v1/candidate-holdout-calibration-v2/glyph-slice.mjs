// Browser-local read-only slice projection. Full original Range evidence remains separate.
export function sampleGlyphSlice(element, bounds) {
  const node = element.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE || element.childNodes.length !== 1) throw Error('Expected one real alert text node');
  const text = node.nodeValue, fragments = [], rects = [];
  for (const match of text.matchAll(/\S+/gu)) {
    const start = Math.max(bounds.start, match.index);
    const end = Math.min(bounds.end, match.index + match[0].length);
    if (start >= end) continue;
    const range = document.createRange();
    range.setStart(node, start); range.setEnd(node, end);
    const selected = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0);
    const rectStart = rects.length;
    for (const r of selected) {
      const hits = [0.08, 0.5, 0.92].map(fraction => {
        const top = document.elementFromPoint(r.left + r.width * fraction, r.top + r.height / 2);
        return Boolean(top && (top === element || element.contains(top)));
      });
      rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, hits });
    }
    fragments.push({ start, end, text: range.toString(), rectStart, rectCount: rects.length - rectStart });
    range.detach();
  }
  return { method: 'non-whitespace-slice-v2', fullText: text, start: bounds.start, end: bounds.end,
    text: text.slice(bounds.start, bounds.end), fragments, rects };
}
export function glyphSliceCoverage(sample) {
  const g = sample?.glyph;
  if (!g || g.method !== 'non-whitespace-slice-v2' || g.start !== sample.start || g.end !== sample.end ||
      typeof g.fullText !== 'string' || g.text !== sample.text ||
      g.fullText.slice(g.start, g.end) !== sample.text || !Array.isArray(g.fragments) || !Array.isArray(g.rects)) return false;
  const expected = [...g.fullText.matchAll(/\S+/gu)].map(m => ({ start: Math.max(g.start, m.index), end: Math.min(g.end, m.index + m[0].length) }))
    .filter(f => f.start < f.end);
  if (!expected.length || expected.length !== g.fragments.length) return false;
  let offset = 0;
  for (let i = 0; i < expected.length; i++) {
    const a = g.fragments[i], e = expected[i];
    if (a.start !== e.start || a.end !== e.end || a.text !== g.fullText.slice(e.start, e.end) ||
        a.rectStart !== offset || !Number.isInteger(a.rectCount) || a.rectCount < 1) return false;
    offset += a.rectCount;
  }
  return offset === g.rects.length && g.rects.every(r => [r.left, r.right, r.top, r.bottom].every(Number.isFinite) &&
    r.right > r.left && r.bottom > r.top && Array.isArray(r.hits) && r.hits.length === 3 && r.hits.every(v => typeof v === 'boolean'));
}
