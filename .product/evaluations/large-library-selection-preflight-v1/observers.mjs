// Same clipboard denial and trusted-action evidence as O39; compact receipts avoid cloning a 43 MB payload.
export async function installObservers(context) {
  await context.addInitScript(() => {
    const calls = [];
    const clipboard = Object.freeze(Object.fromEntries(['read', 'readText', 'write', 'writeText'].map(method => [method, async () => {
      calls.push(method); throw Error('Owned clipboard denial');
    }])));
    Object.defineProperty(navigator, 'clipboard', { configurable: false, value: clipboard });
    const exec = command => { calls.push(`execCommand:${command}`); return false; };
    document.execCommand = exec;
    window.observerGuard = { calls, intact: () => navigator.clipboard === clipboard && document.execCommand === exec };
    window.observerGestures = []; window.observerReceipts = [];
    for (const type of ['click', 'input', 'change', 'focusin']) document.addEventListener(type, event => {
      window.observerGestures.push({ type, trusted: event.isTrusted,
        label: event.target.getAttribute?.('aria-label') || event.target.closest?.('button')?.textContent || event.target.tagName });
    }, true);
    const native = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (message, ...args) => {
      const entry = { type: message.type, count: Array.isArray(message.prompts) ? message.prompts.length : undefined };
      window.observerReceipts.push(entry);
      const received = reply => { entry.ok = reply?.ok; entry.error = reply?.error; entry.received = true; return reply; };
      if (typeof args.at(-1) === 'function') { const callback = args.pop(); return native(message, ...args, reply => callback(received(reply))); }
      return native(message, ...args).then(received);
    };
  });
}
