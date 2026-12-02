import { performance } from "node:perf_hooks";

export async function installGuards(context) {
  await context.addInitScript(() => {
    const calls = [];
    const clipboard = Object.freeze(Object.fromEntries(["read", "readText", "write", "writeText"].map(method => [method, async () => {
      calls.push(method);
      throw new Error("Owned diagnostic blocks the clipboard backend");
    }])));
    Object.defineProperty(navigator, "clipboard", { configurable: false, value: clipboard });
    const original = document.execCommand.bind(document);
    const exec = (command, ...args) => {
      if (["copy", "cut"].includes(String(command).trim().toLowerCase())) {
        calls.push(`execCommand:${command}`);
        return false;
      }
      return original(command, ...args);
    };
    document.execCommand = exec;
    window.__pd062Guard = {
      calls,
      preflight: null,
      intact: () => navigator.clipboard === clipboard && document.execCommand === exec
    };
  });
}

export async function verifyGuards(page) {
  return page.evaluate(async () => {
    const guard = window.__pd062Guard;
    if (!guard?.intact() || guard.calls.length) throw new Error("Guard missing or clipboard route attempted before preflight");
    const rejected = [];
    for (const method of ["read", "readText", "write", "writeText"]) {
      try { await navigator.clipboard[method]("OWNED PREFLIGHT ONLY"); } catch { rejected.push(method); }
    }
    const execResults = [document.execCommand("copy"), document.execCommand("cut")];
    const receipt = { rejected, execResults, calls: [...guard.calls], intact: guard.intact() };
    receipt.passed = rejected.length === 4 && execResults.every(value => value === false) && receipt.calls.length === 6 && receipt.intact;
    guard.preflight = receipt;
    guard.calls.length = 0;
    if (!receipt.passed) throw new Error("Owned clipboard denial preflight failed");
    return receipt;
  });
}

export async function measureReveal(page, query, expectedCommands, markerPrefix) {
  const automationStart = performance.now();
  const measured = await page.evaluate(({ query, count, prefix }) => new Promise((resolve, reject) => {
    const guard = window.__pd062Guard;
    const input = document.querySelector('[aria-label="Search prompts"]');
    const rowOwner = document.querySelector(".pd-sidebar-prompts > .space-y-1");
    if (!guard?.intact() || !guard.preflight?.passed || guard.calls.length || !input || !rowOwner) {
      reject(new Error("Diagnostic guard or manager controls are unavailable"));
      return;
    }
    if (rowOwner.querySelectorAll("button").length !== 0) {
      reject(new Error("Fresh broad reveal must begin with zero matching rows"));
      return;
    }
    let scans = 0;
    let scanMs = 0;
    let finished = false;
    let observer;
    let inputEventTrusted;
    let inputAtCapture;
    const onInput = event => {
      if (event.target !== input) return;
      document.removeEventListener("input", onInput, true);
      inputEventTrusted = event.isTrusted;
      inputAtCapture = input.value;
      performance.mark(`${prefix}:input`);
    };
    const timer = setTimeout(() => {
      observer.disconnect();
      document.removeEventListener("input", onInput, true);
      reject(new Error("Owned reveal exceeded its five-second observation cap"));
    }, 5000);
    const checkRows = () => {
      if (finished) return;
      const scanStart = performance.now();
      const actual = rowOwner.childElementCount;
      const endpointButtons = rowOwner.firstElementChild?.tagName === "BUTTON" && rowOwner.lastElementChild?.tagName === "BUTTON";
      scans += 1;
      scanMs += performance.now() - scanStart;
      if (actual !== count || !endpointButtons) return;
      const countReady = { childElementCount: actual, firstTag: rowOwner.firstElementChild.tagName, lastTag: rowOwner.lastElementChild.tagName };
      finished = true;
      observer.disconnect();
      performance.mark(`${prefix}:rows`);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        clearTimeout(timer);
        performance.mark(`${prefix}:two-raf`);
        const marks = Object.fromEntries(["input", "rows", "two-raf"].map(name => [
          name, performance.getEntriesByName(`${prefix}:${name}`).at(-1).startTime
        ]));
        resolve({
          marks, inputToRowsMs: marks.rows - marks.input,
          rowsToTwoRafMs: marks["two-raf"] - marks.rows,
          inputToTwoRafMs: marks["two-raf"] - marks.input,
          actualInput: input.value, inputAtCapture, inputEventTrusted,
          rowCount: actual, countReady, observerScans: scans, observerScanMs: scanMs,
          guardsIntact: guard.intact(), clipboardCalls: [...guard.calls]
        });
      }));
    };
    observer = new MutationObserver(checkRows);
    observer.observe(rowOwner, { childList: true });
    document.addEventListener("input", onInput, true);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, query);
    input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: query }));
    checkRows();
  }), { query, count: expectedCommands.length, prefix: markerPrefix });
  const automationElapsedMs = performance.now() - automationStart;
  const rendered = await page.evaluate(() => [...document.querySelectorAll(".pd-sidebar-prompts button")]
    .map(row => row.querySelector("div.mt-1")?.textContent.trim()));
  return {
    ...measured, automationElapsedMs,
    automationBeyondMarkedWindowMs: automationElapsedMs - measured.inputToTwoRafMs,
    renderedCommands: rendered,
    exactOrder: JSON.stringify(rendered) === JSON.stringify(expectedCommands)
  };
}

function category(name) {
  if (/^(MinorGC|MajorGC|GCEvent|V8\.GC)/.test(name)) return "gc";
  if (["UpdateLayoutTree", "RecalculateStyles"].includes(name)) return "style";
  if (name === "Layout") return "layout";
  if (["PrePaint", "Paint", "PaintImage"].includes(name)) return "paint";
  if (["FunctionCall", "EvaluateScript", "EventDispatch", "RunMicrotasks", "TimerFire", "FireAnimationFrame", "V8.Execute"].includes(name)) return "scripting";
  return undefined;
}

export function attributeWindow(traceEvents, startName, endName) {
  const starts = traceEvents.filter(event => event.name === startName && String(event.cat).includes("user_timing"));
  const ends = traceEvents.filter(event => event.name === endName && String(event.cat).includes("user_timing"));
  if (starts.length !== 1 || ends.length !== 1) return { conclusive: false, reason: "Missing or repeated interval markers" };
  const start = starts[0];
  const end = ends[0];
  if (start.pid !== end.pid || start.tid !== end.tid || !(end.ts > start.ts)) {
    return { conclusive: false, reason: "Marker thread or clock interval mismatch" };
  }
  const threadEvents = traceEvents.filter(event => event.pid === start.pid && event.tid === start.tid)
    .sort((left, right) => left.ts - right.ts);
  const intervals = [];
  const beginStack = [];
  let unmatched = 0;
  for (const event of threadEvents) {
    if (event.ph === "X" && event.dur > 0) intervals.push({ ...event, end: event.ts + event.dur });
    if (event.ph === "B") beginStack.push(event);
    if (event.ph === "E") {
      const begin = beginStack.pop();
      if (begin && event.ts > begin.ts) intervals.push({ ...begin, end: event.ts });
      else if (event.ts >= start.ts && event.ts <= end.ts) unmatched += 1;
    }
  }
  unmatched += beginStack.filter(event => event.ts < end.ts).length;
  const clipped = intervals.filter(event => event.end > start.ts && event.ts < end.ts)
    .map((event, index) => ({ ...event, index, ts: Math.max(event.ts, start.ts), end: Math.min(event.end, end.ts), childrenDuration: 0 }))
    .sort((left, right) => left.ts - right.ts || right.end - left.end || left.index - right.index);
  const stack = [];
  const selfUs = { scripting: 0, gc: 0, style: 0, layout: 0, paint: 0, other: 0 };
  let coveredUs = 0;
  for (const event of clipped) {
    while (stack.length && event.ts >= stack.at(-1).end) stack.pop();
    const parent = stack.at(-1);
    if (parent && event.end > parent.end) return { conclusive: false, reason: "Crossing synchronous trace intervals", pid: start.pid, tid: start.tid };
    const duration = event.end - event.ts;
    if (parent) parent.childrenDuration += duration;
    else coveredUs += duration;
    event.category = category(event.name) || "other";
    stack.push(event);
  }
  const unknownSelfUs = {};
  for (const event of clipped) {
    const duration = event.end - event.ts - event.childrenDuration;
    selfUs[event.category] += duration;
    if (event.category === "other") unknownSelfUs[event.name] = (unknownSelfUs[event.name] || 0) + duration;
  }
  return {
    conclusive: unmatched === 0 && coveredUs > 0,
    reason: unmatched ? "Unmatched synchronous begin/end events" : coveredUs ? null : "No synchronous coverage",
    pid: start.pid, tid: start.tid, markerWindowMs: (end.ts - start.ts) / 1000,
    coveredMainThreadMs: coveredUs / 1000,
    uncoveredWindowMs: (end.ts - start.ts - coveredUs) / 1000,
    selfMs: Object.fromEntries(Object.entries(selfUs).map(([name, value]) => [name, value / 1000])),
    unknownSelfMsByName: Object.fromEntries(Object.entries(unknownSelfUs).map(([name, value]) => [name, value / 1000])),
    unmatched,
    otherThreads: "Retained in raw trace and excluded from this main-thread sum"
  };
}

export function attributeReveal(traceEvents, prefix) {
  return {
    primary: attributeWindow(traceEvents, `${prefix}:input`, `${prefix}:rows`),
    secondary: attributeWindow(traceEvents, `${prefix}:rows`, `${prefix}:two-raf`),
    combined: attributeWindow(traceEvents, `${prefix}:input`, `${prefix}:two-raf`)
  };
}
