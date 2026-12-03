// Read-only DOM sampler: viewport fit and actual top-element ownership, not inferred overflow clipping.
export function sampleNotice(element) {
  const document = element.ownerDocument;
  const view = document.defaultView;
  const viewport = { width: view.innerWidth, height: view.innerHeight };
  const range = document.createRange();
  range.selectNodeContents(element);
  const textRects = [...range.getClientRects()]
    .filter(rect => rect.width > 0 && rect.height > 0)
    .map(rect => ({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }));
  range.detach();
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
    visible: cssVisible && viewportFit && hitSamples.every(sample => sample.targetOwnsHit)
  };
}

export function noticeVisible(notice) {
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
