export function createDialogController(page, expectedCount, persist) {
  const events = [], comparisons = [];
  let scenario = 'preflight', width = null, armed = null, eventStart = 0, comparisonStart = 0;
  let writes = Promise.resolve(), persistenceError = null;
  const save = () => {
    const snapshot = { expectedNewQuestionCountPerWindow: expectedCount, events: structuredClone(events), comparisons: structuredClone(comparisons), persistenceError };
    writes = writes.then(() => persist(snapshot)).catch(error => { persistenceError = String(error); });
    return writes;
  };
  page.on('dialog', async dialog => {
    const event = { scenario, width, phase: armed?.name ?? null, type: dialog.type(), message: dialog.message(), classification: 'unexpected', response: 'none' };
    const exactNew = event.type === 'confirm' && event.message === 'Discard unsaved changes and create a new prompt?';
    if (armed) armed.count++;
    if (armed && exactNew && armed.count === 1) {
      event.classification = 'authorized-new-discard';
      event.response = 'accept';
      events.push(event);
      await save();
      if (!persistenceError) await dialog.accept();
      return;
    }
    const legacyCancel = scenario === 'cancel-dirty-stage' && !armed && event.type === 'confirm' &&
      event.message === 'Discard this unsaved prompt and continue? Copy any text you want to reuse first.';
    if (legacyCancel) {
      event.classification = 'original-dirty-stage-cancel-control';
      event.response = 'original-observer-dismiss';
    }
    events.push(event);
    await save();
    // The original legacy handler still owns its intentional dismissal.
    // Unexpected questions are never newly accepted; the old action may stop at its existing bound.
  });
  return {
    async begin(id, viewportWidth) {
      scenario = id; width = viewportWidth; eventStart = events.length; comparisonStart = comparisons.length;
      await save();
    },
    async expect(name, action) {
      if (armed) throw Error('Overlapping owned dialog windows');
      const window = { name, count: 0 }; armed = window;
      await save();
      try { return await action(); }
      finally {
        comparisons.push({ scenario, width, phase: name, actualCount: window.count, expectedCount, passed: window.count === expectedCount });
        armed = null; await save();
      }
    },
    async finishObservation() {
      await writes;
      const observed = events.slice(eventStart), checked = comparisons.slice(comparisonStart);
      return { events: structuredClone(observed), comparisons: structuredClone(checked), passed: !persistenceError && observed.every(e => e.classification !== 'unexpected') && checked.every(c => c.passed) };
    },
    async finish() { await save(); }
  };
}
