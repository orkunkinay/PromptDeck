import { boundaryChecks } from './boundary-gates.mjs';
// Reusable owned-page factory. Playwright alone handles dialogs; CDP observes and issues loader-bound reload.
export async function createReloadBoundary({ context, page, record, protocol, save = async () => {} }) {
  if (page.listenerCount('dialog') || context.listenerCount('dialog')) throw Error('Competing dialog listener: exactly one owned handler required');
  const session = await context.newCDPSession(page);
  await session.send('Page.enable');
  let active, sequence = 0, disposed = false, failed = false;
  const listeners = [];
  for (const method of ['Page.javascriptDialogOpening','Page.javascriptDialogClosed','Page.frameNavigated','Page.frameAttached']) {
    const listener = payload => { if (active) active.events.push({ seq: ++sequence, method, payload }); };
    listeners.push([method, listener]); session.on(method, listener);
  }
  const dialogListener = dialog => {
    const action = active;
    const entry = { phase: action?.phase ?? record.phase, type: dialog.type(), message: dialog.message(), classification: 'unknown', handled: false };
    record.dialogs.push(entry);
    const known = action && action.handlers.length === 0 && dialog.type() === 'beforeunload';
    entry.policy = known ? action.expect === 'none' ? 'dismiss' : action.expect : 'dismiss-unknown';
    if (known) entry.classification = action.expect === 'none' ? 'unexpected-product-control-beforeunload' : record.kind === 'calibration' ? 'synthetic-calibration-beforeunload' : 'product-dirty-beforeunload';
    if (action) action.handlers.push(entry);
    const receipt = (async () => {
      try { await (entry.policy === 'accept' ? dialog.accept() : dialog.dismiss()); entry.handled = true; entry.handledSeq = ++sequence; }
      catch (error) { entry.error = String(error); }
    })();
    if (action) action.pending.push(receipt);
  };
  page.on('dialog', dialogListener);
  const documentProof = () => page.evaluate(() => ({ id: window.reloadObserverDocument, url: location.href,
    navigationType: performance.getEntriesByType('navigation')[0]?.type ?? null }));
  async function reload(phase, before, expect) {
    if (disposed || failed || active || !['none','dismiss','accept'].includes(expect)) throw Error('Invalid or concurrent owned reload');
    if (record.dialogs.some(dialog => dialog.classification === 'unknown' || !dialog.handled)) throw Error('Prior unknown/unhandled dialog');
    const pending = [];
    const action = { phase, expect, reloadAttempted: true, events: [], handlers: [] };
    Object.defineProperty(action, 'pending', { value: pending, enumerable: false });
    (record.reloadActions ??= []).push(action); record.phase = phase; await save();
    active = action;
    const deadline = Date.now() + protocol.limits.reloadMs;
    let timer;
    const bounded = promise => Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => { action.timedOut = true; reject(Error('Owned CDP reload 5-second cap')); }, Math.max(1, deadline - Date.now()));
    })]).finally(() => clearTimeout(timer));
    try {
      await bounded((async () => {
        const initial = await session.send('Page.getFrameTree');
        action.beforeFrame = initial.frameTree.frame; action.beforeChildFrames = initial.frameTree.childFrames?.length ?? 0;
        action.beforeDocument = await documentProof();
        if (action.beforeChildFrames || action.beforeFrame.parentId || !action.beforeFrame.loaderId ||
            action.beforeDocument.id !== before.document.id || action.beforeDocument.url !== before.document.url || action.beforeFrame.url !== before.document.url) throw Error('Exact owned top loader/document preflight failed');
        action.command = { method: 'Page.reload', params: { loaderId: action.beforeFrame.loaderId } };
        action.commandIssuedSeq = ++sequence;
        // Do not wait for navigation; a real dismissal has no new document.
        const command = session.send(action.command.method, action.command.params).then(() => { action.commandAcknowledged = true; }, error => { action.commandError = String(error); });
        while (Date.now() < deadline) {
          if (action.commandError) throw Error(action.commandError);
          if (action.pending.length) await Promise.all(action.pending);
          const opened = action.events.filter(event => event.method === 'Page.javascriptDialogOpening');
          const closed = action.events.filter(event => event.method === 'Page.javascriptDialogClosed');
          if (opened.length > 1 || closed.length > 1 || action.handlers.length > 1 || action.handlers.some(entry => entry.classification === 'unknown' || entry.error)) throw Error('Unknown/duplicate dialog boundary');
          if (expect === 'none' && opened.length === 1 && closed.length === 1 && action.handlers[0]?.handled) throw Error('Observed unexpected product-control beforeunload');
          const mainNavigations = action.events.filter(event => event.method === 'Page.frameNavigated' && !event.payload.frame.parentId);
          if (mainNavigations.length > 1) throw Error('Duplicate main-frame navigation');
          const decisionObserved = expect === 'none' ? opened.length === 0 && closed.length === 0 : opened.length === 1 && closed.length === 1 && action.handlers[0]?.handled;
          if (action.commandAcknowledged && decisionObserved) {
            const current = await session.send('Page.getFrameTree');
            action.afterFrame = current.frameTree.frame; action.afterChildFrames = current.frameTree.childFrames?.length ?? 0;
            const navigationObserved = mainNavigations.some(event => event.payload.frame.id === action.beforeFrame.id && event.payload.frame.loaderId === action.afterFrame.loaderId && event.payload.frame.loaderId !== action.beforeFrame.loaderId);
            if (expect === 'dismiss' || (action.afterFrame.loaderId !== action.beforeFrame.loaderId && navigationObserved)) {
              try { action.afterAction = await documentProof(); }
              catch (error) {
                if (!/Execution context was destroyed|Cannot find context|most likely because of a navigation/.test(String(error))) throw error;
              }
              if (action.afterAction?.id && (expect === 'dismiss' || action.afterAction.id !== action.beforeDocument.id)) {
                action.checks = boundaryChecks(action, expect);
                if (!Object.values(action.checks).every(value => value === true)) throw Error('CDP event/loader/document decision gates failed');
                await command;
                action.reloadResolved = expect !== 'dismiss';
                action.reloadDisposition = expect === 'dismiss' ? 'cancelled-after-known-beforeunload-dismiss' : 'new-document';
                return action;
              }
            }
          }
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        action.timedOut = true; throw Error('Owned CDP reload 5-second cap');
      })());
      return action;
    } catch (error) { failed = true; action.fault = String(error); throw error; }
    finally { active = undefined; }
  }
  reload.dispose = async () => {
    disposed = true; page.off('dialog', dialogListener);
    for (const [method, listener] of listeners) session.off(method, listener);
    await session.detach();
  };
  return reload;
}
