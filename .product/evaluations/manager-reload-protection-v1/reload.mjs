// Same real reload/Dialog boundary as frozen O101, including awaited handling and its five-second cap.
export function reloadBoundary(page, record, protocol, save) {
  const pending = new Set();
  page.on('dialog', dialog => {
    const action = (async () => {
      const entry = { phase: record.phase, type: dialog.type(), message: dialog.message(), classification: 'unknown', handled: false };
      record.dialogs.push(entry);
      const first = ['reload','reload-accept'].includes(record.phase) && record.dialogs.filter(item => item.phase === record.phase).length === 1;
      try {
        if (first && dialog.type() === 'beforeunload') {
          entry.classification = record.kind === 'calibration' ? 'synthetic-calibration-beforeunload' : record.kind === 'dirty' ? 'product-dirty-beforeunload' : 'unexpected-product-control-beforeunload';
          entry.policy = record.kind === 'calibration' || record.phase === 'reload-accept' ? 'accept' : 'dismiss';
          await (entry.policy === 'accept' ? dialog.accept() : dialog.dismiss()); entry.handled = true;
        } else { entry.policy = 'dismiss-unknown'; await dialog.dismiss(); entry.handled = true; }
      } catch (error) { entry.error = String(error); }
    })();
    pending.add(action); void action.finally(() => pending.delete(action));
  });
  return async (phase, before) => {
    record.phase = phase;
    const result = { phase, reloadAttempted: true };
    (record.reloadActions ??= []).push(result); await save();
    const deadline = Date.now() + protocol.limits.reloadMs;
    try { await page.reload({ timeout: protocol.limits.reloadMs }); result.reloadResolved = true; }
    catch (error) { result.reloadError = String(error); result.reloadResolved = false; }
    while (pending.size) {
      const remaining = deadline - Date.now(); let timer;
      if (remaining <= 0) throw Error('Reload/dialog adjudication cap');
      try { await Promise.race([Promise.all([...pending]), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Reload/dialog adjudication cap')), remaining); })]); }
      finally { clearTimeout(timer); }
    }
    if (Date.now() > deadline) throw Error('Reload/dialog adjudication cap');
    result.afterAction = await page.evaluate(() => ({ id: window.reloadObserverDocument, url: location.href, navigationType: performance.getEntriesByType('navigation')[0]?.type ?? null }));
    const dialogs = record.dialogs.filter(dialog => dialog.phase === phase);
    const dismissed = dialogs.length === 1 && dialogs[0].type === 'beforeunload' && dialogs[0].handled && dialogs[0].policy === 'dismiss';
    const same = before.document.id === result.afterAction.id;
    const cancelled = !result.reloadResolved && result.reloadError?.includes('navigation cancelled by beforeunload dialog');
    result.reloadDisposition = dismissed && same && cancelled ? 'cancelled-after-known-beforeunload-dismiss' : result.reloadResolved && !same ? 'new-document' : 'unclassified';
    if (record.dialogs.some(dialog => dialog.classification === 'unknown' || !dialog.handled)) throw Error('Unknown or unhandled dialog; first raw retained');
    return result;
  };
}
