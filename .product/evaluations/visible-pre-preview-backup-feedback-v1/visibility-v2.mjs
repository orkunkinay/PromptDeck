// Read-only DOM sampler: viewport fit and actual top-element ownership, not inferred overflow clipping.
export function sampleNotice(element) {
  const document = element.ownerDocument;
  const view = document.defaultView;
  const viewport = { width: view.innerWidth, height: view.innerHeight };
  const fullRange = document.createRange();
  fullRange.selectNodeContents(element);
  const rectValue = rect => ({left:rect.left, top:rect.top, right:rect.right, bottom:rect.bottom});
  const allTextRects = [...fullRange.getClientRects()].map(rectValue);
  fullRange.detach();
  const textNodes = [];
  const fragments = [];
  const textRects = [];
  const walker = document.createTreeWalker(element, 4);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const nodeIndex = textNodes.length;
    textNodes.push(node.nodeValue);
    for (const match of node.nodeValue.matchAll(/\S+/gu)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rects = [...range.getClientRects()]
        .filter(rect => rect.width > 0 && rect.height > 0).map(rectValue);
      range.detach();
      const rectStart = textRects.length;
      textRects.push(...rects);
      fragments.push({nodeIndex, start:match.index, end:match.index+match[0].length,
        text:match[0], rectStart, rectCount:rects.length});
    }
  }
  const ancestors = [];
  let cssVisible = element.isConnected;
  for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
    const style = view.getComputedStyle(ancestor);
    if (style.display === 'none' || style.visibility === 'hidden' ||
        style.visibility === 'collapse' || Number(style.opacity) === 0) cssVisible = false;
    ancestors.push({
      tag: ancestor.tagName,
      position: style.position,
      overflowX: style.overflowX,
      overflowY: style.overflowY,
      transform: style.transform,
      contain: style.contain
    });
  }
  const hitSamples = textRects.flatMap((line, lineIndex) => [0.08, 0.5, 0.92].map(fraction => {
    const x = line.left + (line.right - line.left) * fraction;
    const y = (line.top + line.bottom) / 2;
    const top = document.elementFromPoint(x, y);
    return {
      lineIndex, fraction, x, y,
      targetOwnsHit: Boolean(top && (top === element || element.contains(top))),
      top: top ? { tag: top.tagName, id: top.id, role: top.getAttribute('role') } : null
    };
  }));
  const viewportFit = textRects.length > 0 && textRects.every(line =>
    line.left >= 0 && line.top >= 0 && line.right <= viewport.width && line.bottom <= viewport.height);
  return {
    text: element.textContent.trim(),
    role: element.getAttribute('role'),
    cssVisible, viewport, textRects, hitSamples, ancestors,
    visibilityMethod: "glyph-ranges-v2", textNodes, fragments, allTextRects,
    visible: cssVisible && viewportFit && hitSamples.every(sample => sample.targetOwnsHit)
  };
}

export function noticeVisible(notice) {
  if (notice.visibilityMethod !== 'glyph-ranges-v2' ||
      !Array.isArray(notice.textNodes) || !Array.isArray(notice.fragments) ||
      !notice.textNodes.every(text => typeof text === 'string') ||
      notice.textNodes.join('').trim() !== notice.text) return false;
  const expected = notice.textNodes.flatMap((text,nodeIndex) =>
    [...text.matchAll(/\S+/gu)].map(match => ({nodeIndex,start:match.index,
      end:match.index+match[0].length,text:match[0]})));
  if (!expected.length || expected.length !== notice.fragments.length) return false;
  let rectStart = 0;
  for (let index=0; index<expected.length; index++) {
    const fragment = notice.fragments[index];
    for (const key of ['nodeIndex','start','end','text']) {
      if (fragment[key] !== expected[index][key]) return false;
    }
    if (fragment.rectStart !== rectStart || !Number.isInteger(fragment.rectCount) || fragment.rectCount < 1) return false;
    rectStart += fragment.rectCount;
  }
  if (!Array.isArray(notice.textRects) || rectStart !== notice.textRects.length) return false;
  return sampledVisible(notice);
}

function sampledVisible(notice) {
  const { viewport, textRects, hitSamples } = notice;
  if (notice.cssVisible !== true || !viewport || !Array.isArray(textRects) ||
      !textRects.length || !Array.isArray(hitSamples) || hitSamples.length !== textRects.length * 3) return false;
  return textRects.every((line, lineIndex) => {
    if (![line.left, line.top, line.right, line.bottom, viewport.width, viewport.height].every(Number.isFinite) ||
        line.left < 0 || line.top < 0 || line.right > viewport.width || line.bottom > viewport.height ||
        line.right <= line.left || line.bottom <= line.top) return false;
    return [0.08, 0.5, 0.92].every((fraction, offset) => {
      const sample = hitSamples[lineIndex * 3 + offset];
      const expectedX = line.left + (line.right - line.left) * fraction;
      const expectedY = (line.top + line.bottom) / 2;
      return sample.lineIndex === lineIndex && sample.fraction === fraction &&
        Math.abs(sample.x - expectedX) < 0.001 && Math.abs(sample.y - expectedY) < 0.001 &&
        sample.targetOwnsHit === true && Boolean(sample.top);
    });
  });
}
