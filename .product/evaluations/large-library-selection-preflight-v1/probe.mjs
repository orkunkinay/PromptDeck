// Shared self-contained function: expected fixtures in Node; actual read-only data inside the owned page.
export async function compactProbe({ expected, targetId }) {
  function tagged(value) {
    if (value === undefined) return ['undefined'];
    if (value === null) return ['null'];
    if (Array.isArray(value)) return ['array', value.length, Reflect.ownKeys(value).filter(key => key !== 'length').map(String).sort().map(key => [key, tagged(value[key])])];
    if (typeof value === 'object') return ['object', Reflect.ownKeys(value).map(String).sort().map(key => [key, tagged(value[key])])];
    return [typeof value, typeof value === 'number' && Object.is(value, -0) ? '-0' : value];
  }
  const hash = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  // Fixed 32-record chunks avoid an extra full-library tagged tree/string.
  const recordsHash = async (records, ownShape) => {
    const chunks = [];
    for (let index = 0; index < records.length; index += 32) {
      const chunk = records.slice(index, index + 32);
      chunks.push(await hash(JSON.stringify(ownShape ? tagged(chunk) : chunk)));
    }
    const extraKeys = Reflect.ownKeys(records).filter(key => key !== 'length' && !/^(0|[1-9][0-9]*)$/.test(String(key))).map(String).sort();
    const extras = extraKeys.map(key => [key, tagged(records[key])]);
    return hash(JSON.stringify({ format: 'ordered-chunks-v1', count: records.length, chunkSize: 32, extras, chunks }));
  };
  const sort = records => {
    const sorted = [...records].sort((a, b) => a.id.localeCompare(b.id));
    for (const key of Reflect.ownKeys(records)) {
      if (key !== 'length' && !/^(0|[1-9][0-9]*)$/.test(String(key))) Object.defineProperty(sorted, key, { value: records[key], enumerable: true });
    }
    return sorted;
  };
  let data = expected;
  if (!data) {
    const publicReply = await chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' });
    if (publicReply?.ok !== true) throw Error(publicReply?.error ?? 'Actual public read failed');
    const settingsReply = await chrome.runtime.sendMessage({ type: 'SETTINGS_GET' });
    if (settingsReply?.ok !== true) throw Error(settingsReply?.error ?? 'Actual settings read failed');
    const native = await new Promise((resolve, reject) => {
      const request = indexedDB.open('PromptDeckDB');
      request.onupgradeneeded = () => { request.transaction.abort(); reject(Error('Existing native DB required')); };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result, result = { version: db.version, stores: [...db.objectStoreNames] };
        const transaction = db.transaction(['prompts', 'meta'], 'readonly');
        const prompts = transaction.objectStore('prompts').getAll(), meta = transaction.objectStore('meta').getAll();
        prompts.onsuccess = () => { result.prompts = prompts.result; };
        meta.onsuccess = () => { result.meta = meta.result; };
        transaction.oncomplete = () => { db.close(); resolve(result); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
      };
    });
    data = { prompts: publicReply.data, native, settings: settingsReply.data, storage: await chrome.storage.local.get(null) };
  }
  const publicCanonical = sort(data.prompts), nativeCanonical = sort(data.native.prompts);
  const result = {
    count: data.prompts.length, nativeCount: data.native.prompts.length,
    publicOrderedSha256: await recordsHash(data.prompts, false),
    publicOwnShapeSha256: await recordsHash(publicCanonical, true),
    nativeOrderedSha256: await recordsHash(data.native.prompts, false),
    nativeOwnShapeSha256: await recordsHash(nativeCanonical, true),
    commandTokensSha256: await recordsHash(nativeCanonical.map(record => ({ id: record.id, commandTokens: record.commandTokens })), true),
    nativeMetaSha256: await hash(JSON.stringify(tagged(data.native.meta))),
    nativeVersion: data.native.version, nativeStores: data.native.stores,
    settingsSha256: await hash(JSON.stringify(tagged(data.settings))), storageSha256: await hash(JSON.stringify(tagged(data.storage))),
    target: data.prompts.find(record => record.id === targetId) ?? null
  };
  return result;
}

export async function editorProbe() {
  const field = label => document.querySelector(`[aria-label="${label}"]`)?.value ?? null;
  const body = field('Prompt content');
  const digest = body === null ? null : [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body)))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return { title: field('Prompt title'), command: field('Command'), body, bodySha256: digest,
    selectedCommands: [...document.querySelectorAll('.pd-sidebar-prompts button[aria-current="true"] div.mt-1')].map(node => node.textContent),
    query: field('Search prompts'), rowCount: document.querySelectorAll('.pd-sidebar-prompts button').length,
    noMatchVisible: [...document.querySelectorAll('[role="status"]')].some(node => node.getClientRects().length && node.textContent.includes('No prompts match your search.')),
    guard: { intact: window.observerGuard?.intact() === true, calls: [...(window.observerGuard?.calls ?? [])] },
    gestures: structuredClone(window.observerGestures ?? []) };
}
