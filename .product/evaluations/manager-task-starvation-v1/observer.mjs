export function idleGate(sample, rule) {
  return sample.visibility === 'visible' && sample.count >= rule.minCallbacks && sample.maxGapMs !== null && sample.maxGapMs <= rule.maxGapMs;
}
export function gaps(timestamps) {
  return timestamps.slice(1).map((at, index) => ({
    from: timestamps[index],
    to: at,
    ms: at - timestamps[index]
  }));
}
export function summarize(timestamps) {
  const intervals = gaps(timestamps);
  return {
    count: timestamps.length,
    maxGapMs: intervals.length ? Math.max(...intervals.map(x => x.ms)) : null
  };
}
export function operationGaps(timestamps, start, end) {
  return gaps(timestamps).filter(x => x.from < end && x.to > start).map(x => ({
    ...x,
    overlapMs: Math.max(0, Math.min(x.to, end) - Math.max(x.from, start))
  }));
}
export function decision(runs, rule) {
  if (runs.length !== 4 || runs.some(r => !r.valid)) return {
    conclusive: false,
    reproducible: false,
    reason: 'Incomplete or invalid comparison'
  };
  const controlMax = Math.max(...runs.filter(r => r.size === 100).map(r => r.operation.maxGapMs));
  const large = runs.filter(r => r.size === 5000);
  const reproducible = large.every(r => r.operation.maxGapMs > rule.largeMinimumGapMs && r.operation.maxGapMs > rule.controlMultiplier * controlMax);
  return {
    conclusive: true,
    reproducible,
    controlMax,
    thresholdMs: Math.max(rule.largeMinimumGapMs, rule.controlMultiplier * controlMax),
    reason: reproducible ? 'Both large runs exceed strict absolute and control-relative thresholds' : 'No reproducible large-case task gap under the frozen rule'
  };
}
export async function installProbe(page, protocol) {
  await page.evaluate(p => {
    const state = window.__taskGap = {
      visibilityBefore: document.visibilityState,
      visibilityChanges: [{
        state: document.visibilityState,
        at: performance.now()
      }],
      ticks: [],
      pre: [],
      post: [],
      input: null,
      rowsReady: null,
      twoRaf: null,
      done: null,
      error: null
    };
    document.addEventListener('visibilitychange', () => state.visibilityChanges.push({
      state: document.visibilityState,
      at: performance.now()
    }));
    state.interval = setInterval(() => state.ticks.push(performance.now()), p.intervalMs);
    state.collectIdle = async label => {
      const start = performance.now();
      await new Promise(done => setTimeout(done, p.idle.durationMs));
      const end = performance.now(),
        timestamps = state.ticks.filter(t => t >= start && t <= end);
      state[label] = timestamps;
      return {
        start,
        end,
        timestamps,
        visibility: document.visibilityState
      };
    };
    state.prepare = () => {
      const input = document.querySelector('[aria-label="Search prompts"]'),
        owner = document.querySelector('.pd-sidebar-prompts > .space-y-1');
      if (!input || !owner || input.value !== p.missingQuery || owner.firstElementChild?.tagName === 'BUTTON') throw Error('Missing genuine zero state');
      if (!window.__pd062Guard?.intact() || window.__pd062Guard.calls.length) throw Error('Clipboard guard unavailable');
      let timeout,
        observer,
        inputSeen = false,
        settled = false;
      state.done = new Promise((resolve, reject) => {
        const fail = error => {
          state.error = String(error);
          observer?.disconnect();
          clearTimeout(timeout);
          input.removeEventListener('input', capture, true);
          reject(error);
        };
        const check = () => {
          if (settled || !inputSeen) return;
          if (
            owner.childElementCount !== p.size ||
            owner.firstElementChild?.tagName !== 'BUTTON' ||
            owner.lastElementChild?.tagName !== 'BUTTON'
          ) return;
          settled = true;
          state.rowsReady = performance.now();
          observer.disconnect();
          clearTimeout(timeout);
          requestAnimationFrame(() => requestAnimationFrame(async () => {
            state.twoRaf = performance.now();
            while (!state.ticks.some(t => t > state.rowsReady)) await new Promise(done => setTimeout(done, 1));
            resolve({
              input: state.input,
              rowsReady: state.rowsReady,
              twoRaf: state.twoRaf
            });
          }));
        };
        const capture = event => {
          if (inputSeen) return;
          inputSeen = true;
          state.input = {
            at: performance.now(),
            value: input.value,
            trusted: event.isTrusted,
            inputType: event.inputType,
            start: input.selectionStart,
            end: input.selectionEnd
          };
          input.removeEventListener('input', capture, true);
          if (!event.isTrusted || input.value !== p.broadQuery) {
            fail(Error('Trusted exact broad query missing'));
            return;
          }
          timeout = setTimeout(() => fail(Error('Registered result bound reached')), p.caps.operationMs);
          check();
        };
        observer = new MutationObserver(check);
        observer.observe(owner, {
          childList: true
        });
        input.addEventListener('input', capture, true);
      });
      state.done.catch(() => {});
    };
  }, protocol);
}
