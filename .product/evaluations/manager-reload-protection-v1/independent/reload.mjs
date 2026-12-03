import { createReloadBoundary } from '../../manager-reload-protection-v2/reload.mjs';
// This listener exists only during in-page preparation and is removed before CDP navigation ownership.
export function observePreparationDialogs(page, record) {
  const pending = new Set();
  const listener = dialog => {
    const task = (async () => {
      const entry = { phase: record.phase, type: dialog.type(), message: dialog.message(), handled: false, classification: 'unknown' };
      record.dialogs.push(entry);
      try {
        if (record.phase === 'authorised-switch' && dialog.type() === 'confirm' &&
          dialog.message() === 'Discard unsaved changes and switch prompts?' &&
          record.dialogs.filter(d => d.phase === 'authorised-switch').length === 1) {
          entry.classification = 'exact-in-page-discard'; entry.policy = 'accept'; await dialog.accept();
        } else { entry.policy = 'dismiss-unknown'; await dialog.dismiss(); }
        entry.handled = true;
      } catch (error) { entry.error = String(error); }
    })();
    pending.add(task); void task.finally(() => pending.delete(task));
  };
  page.on('dialog', listener);
  return async timeout => {
    let timer;
    try {
      await Promise.race([Promise.all([...pending]), new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Preparation dialog completion cap')), timeout);
      })]);
    } finally { clearTimeout(timer); page.off('dialog', listener); }
    if (record.dialogs.some(d => d.classification === 'unknown' || !d.handled || d.error)) throw Error('Unknown/unconfirmed preparation dialog');
  };
}
export async function createIndependentBoundary({ context, page, record, protocol, save, releasePreparation }) {
  await releasePreparation(protocol.limits.operationMs);
  const boundary = await createReloadBoundary({ context, page, record, protocol, save });
  const run = async (phase, before, expect) => {
    const action = await boundary(phase, before, expect);
    if (!action.checks || !Object.values(action.checks).every(value => value === true)) throw Error('Shared event/loader/document authority failed');
    record.reloadAttempted = true;
    record.afterAction = action.afterAction;
    record.reloadResolved = action.reloadResolved;
    record.disposition = action.reloadDisposition === 'cancelled-after-known-beforeunload-dismiss' ? 'cancelled-known-warning'
      : action.reloadDisposition === 'new-document' ? 'new-document' : 'unclassified';
    record.boundaryAction = action;
    if (record.disposition === 'unclassified') throw Error('Unclassified shared reload authority');
    return action;
  };
  run.dispose = boundary.dispose;
  return run;
}
