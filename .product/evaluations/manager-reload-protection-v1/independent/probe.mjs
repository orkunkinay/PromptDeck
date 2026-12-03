import { capture as originalCapture } from '../../manager-dirty-reload-v1/probe.mjs';
import { nativeSnapshot } from '../../popup-library-readiness-discovery-v1/native-observer.mjs';
export { fixtures, expectedProbe, mutationReceipts } from '../../manager-dirty-reload-v1/probe.mjs';
export async function capture(page, targetId) {
  const state = await originalCapture(page, targetId);
  state.native = await nativeSnapshot(page);
  state.form = await page.evaluate(() => ({
    controls: [...document.querySelectorAll('main input, main textarea, main select')].map(e => ({
      tag: e.tagName, type: e.type, label: e.getAttribute('aria-label') || e.closest('label')?.textContent.trim() || '',
      value: e.value, checked: e.type === 'checkbox' ? e.checked : null
    })),
    versionRail: document.querySelector('[aria-label="Saved prompt versions"]')?.innerText ?? null,
    newDraft: Boolean(document.querySelector('[data-pd-editor-new]')),
    retainedDeleted: Boolean(document.querySelector('[data-pd-editor-deleted]')),
    saveGate: window.reloadSaveGate ? { ...window.reloadSaveGate, release: undefined } : null,
    trustedInputs: structuredClone(window.reloadTrustedInputs ?? [])
  }));
  return state;
}
