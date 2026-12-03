import { navigationFixtures } from '../manager-fixture-preflight-v1/fixtures.mjs';
import { compactProbe, editorProbe } from '../large-library-selection-preflight-v1/probe.mjs';
import { expectedStoredPrompts } from '../popup-library-readiness-discovery-v1/fixture-identity.mjs';
export function fixtures(spec) {
  return navigationFixtures(spec).map(prompt => ({ ...prompt, defaultVersionId: 'v2', versions: [
    { ...prompt.versions[0], content: 'OLDER ' + prompt.body, isDefault: false },
    { ...prompt.versions[0], id: 'v2', label: 'Current default', isDefault: true }
  ] }));
}
export async function expectedProbe(prompts, targetId, savedId) {
  const native = expectedStoredPrompts(prompts).map(prompt => prompt.id === savedId ? {
    ...prompt, useCount: undefined, lastUsedAt: undefined, hostUseStats: undefined
  } : prompt);
  return compactProbe({ expected: { prompts, native: { prompts: native, meta: [{ key: 'seeded', value: true }], version: 1, stores: ['meta', 'prompts'] }, settings: {}, storage: {} }, targetId });
}
export async function capture(page, targetId) {
  const editor = await page.evaluate(editorProbe);
  const document = await page.evaluate(() => {
    const header = document.querySelector('[aria-label="Prompt title"]')?.closest('header');
    const visibleStatus = [...(header?.querySelectorAll('span') ?? [])].filter(node => node.getClientRects().length);
    return { id: window.reloadObserverDocument,
    url: location.href, navigationType: performance.getEntriesByType('navigation')[0]?.type ?? null,
    sticky: navigator.userActivation.hasBeenActive,
    unsaved: visibleStatus.some(node => node.textContent === 'Unsaved changes'),
    saved: visibleStatus.some(node => node.textContent === 'Saved' || node.textContent === 'Saved locally'),
    receipts: structuredClone(window.observerReceipts ?? []),
    fields: Object.fromEntries(['Prompt title','Command','Aliases','Prompt content','Changelog'].map(label => [label, document.querySelector(`[aria-label="${label}"]`)?.value ?? null])) };
  });
  const data = await page.evaluate(async () => {
    const prompts = await chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' });
    const settings = await chrome.runtime.sendMessage({ type: 'SETTINGS_GET' });
    if (!prompts?.ok || !settings?.ok) throw Error('Actual post-action public read not acknowledged');
    return { prompts: prompts.data, settings: settings.data, storage: await chrome.storage.local.get(null) };
  });
  return { editor, document, ...data, fingerprints: await page.evaluate(compactProbe, { targetId }) };
}
export const mutationReceipts = state => (state?.document?.receipts ?? []).filter(receipt => !['PROMPTS_LIST','SETTINGS_GET'].includes(receipt.message.type));
