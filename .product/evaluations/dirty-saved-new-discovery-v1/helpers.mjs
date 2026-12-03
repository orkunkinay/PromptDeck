export async function installObservers(context) {
  await context.addInitScript(() => {
    const calls = [];
    const clipboard = Object.freeze(Object.fromEntries(['read', 'readText', 'write', 'writeText'].map(method => [method, async () => {
      calls.push(method);
      throw new Error('Owned clipboard denial');
    }])));
    Object.defineProperty(navigator, 'clipboard', { configurable: false, value: clipboard });
    const exec = command => { calls.push(`execCommand:${command}`); return false; };
    document.execCommand = exec;
    window.observerGuard = { calls, intact: () => navigator.clipboard === clipboard && document.execCommand === exec };
    window.observerGestures = [];
    window.observerReceipts = [];
    for (const type of ['click', 'input', 'change', 'focusin']) {
      document.addEventListener(type, event => window.observerGestures.push({
        type, trusted: event.isTrusted,
        label: event.target.getAttribute?.('aria-label') || event.target.closest?.('button')?.textContent || event.target.tagName
      }), true);
    }
    const native = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (message, ...args) => {
      const entry = { message: structuredClone(message) };
      window.observerReceipts.push(entry);
      const received = reply => { entry.reply = structuredClone(reply); return reply; };
      if (typeof args.at(-1) === 'function') {
        const callback = args.pop();
        return native(message, ...args, reply => callback(received(reply)));
      }
      return native(message, ...args).then(received);
    };
  });
}

export async function guardPreflight(page) {
  return page.evaluate(async () => {
    const guard = window.observerGuard;
    if (!guard.intact() || guard.calls.length) throw new Error('Owned guard absent or already used');
    let denied = 0;
    for (const method of ['read', 'readText', 'write', 'writeText']) {
      try { await navigator.clipboard[method]('OWNED'); } catch { denied += 1; }
    }
    const exec = ['copy', 'cut', 'paste'].map(command => document.execCommand(command));
    const receipt = { denied, exec, calls: [...guard.calls], intact: guard.intact() };
    guard.calls.length = 0;
    if (denied !== 4 || exec.some(Boolean) || !receipt.intact || receipt.calls.length !== 7) throw new Error('Denial preflight failed');
    return receipt;
  });
}

export const settle = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));

export async function send(page, message) {
  return page.evaluate(async message => {
    const reply = await chrome.runtime.sendMessage(message);
    if (!reply.ok) throw new Error(reply.error);
    return reply.data;
  }, message);
}

export async function selectCommand(page, command) {
  const escaped = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nested = page.locator('div.mt-1', { hasText: new RegExp(`^${escaped}$`) });
  const row = page.locator('.pd-sidebar-prompts button').filter({ has: nested });
  if (await row.count() !== 1 || !await row.isVisible()) throw new Error('Exact visible command row missing');
  await row.click();
}

export async function snapshot(page, label) {
  return {
    label,
    ui: await page.evaluate(() => {
      const fields = Object.fromEntries(['Prompt title', 'Command', 'Aliases', 'Prompt content', 'Changelog'].map(name => {
        const element = document.querySelector(`[aria-label="${name}"]`);
        return [name, element ? { value: element.value, selection: [element.selectionStart, element.selectionEnd, element.selectionDirection] } : null];
      }));
      return {
        fields,
        newStageMarkerPresent: Boolean(document.querySelector('[data-pd-editor-new]')),
        newStageMarkerVisible: [...document.querySelectorAll('[data-pd-editor-new]')].some(element => element.getClientRects().length > 0),
        active: document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName,
        selectedCommands: [...document.querySelectorAll('.pd-sidebar-prompts button[aria-current="true"] div.mt-1')].map(e => e.textContent.trim()),
        unsavedIndicator: [...document.querySelectorAll('span')].some(e => e.textContent.trim() === 'Unsaved changes' && e.getClientRects().length),
        bodyText: document.body.innerText,
        receipts: structuredClone(window.observerReceipts),
        gestures: structuredClone(window.observerGestures),
        guard: { intact: window.observerGuard.intact(), calls: [...window.observerGuard.calls] }
      };
    }),
    saved: await send(page, { type: 'PROMPTS_LIST' })
  };
}
