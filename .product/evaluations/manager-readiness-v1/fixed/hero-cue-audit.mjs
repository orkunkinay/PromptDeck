/** Inspect the main-region code role, excluding the sidebar's Trigger textbox. */
export function heroCueAudit(accessibility, expectedTrigger) {
  const lines = accessibility.split('\n');
  const start = lines.findIndex(line => /^- main(?:\s|:|$)/.test(line));
  if (start < 0) return { mainBlock: '', codeLines: [], matches: false };
  const nextRegion = lines.findIndex((line, index) => index > start && /^-\s/.test(line));
  const mainBlock = lines.slice(start, nextRegion < 0 ? undefined : nextRegion).join('\n');
  const codeLines = mainBlock.split('\n').filter(line => /^\s*- code:\s*/.test(line));
  const expected = new Set([expectedTrigger, JSON.stringify(expectedTrigger), "'" + expectedTrigger + "'"]);
  const matches = codeLines.some(line => expected.has(line.replace(/^\s*- code:\s*/, '').trim()));
  return { mainBlock, codeLines, matches };
}
