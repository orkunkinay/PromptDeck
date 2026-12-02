import fs from "node:fs";

export function openTrace(cdp, file, metadata, caps, budget, fail) {
  const header = JSON.stringify({ metadata }).slice(0, -1) + ',"traceEvents":[';
  const footer = "]}\n";
  if (Buffer.byteLength(header + footer) > caps.traceBytesPerFile || budget.bytes + Buffer.byteLength(header + footer) > caps.traceBytesTotal) throw new Error("Trace byte cap reached before capture");
  const descriptor = fs.openSync(file, "wx", 0o600);
  fs.writeSync(descriptor, header);
  let bytes = Buffer.byteLength(header);
  budget.bytes += bytes;
  const events = [];
  const excludedChunks = [];
  const bufferUsage = [];
  let complete;
  let closed = false;
  let accepting = true;
  let resolveComplete;
  let stopping;
  const completion = new Promise(resolve => { resolveComplete = resolve; });

  const collected = ({ value }) => {
    if (!accepting || closed || value.length === 0) return;
    const encoded = (events.length ? "," : "") + value.map(event => JSON.stringify(event)).join(",");
    const incoming = Buffer.byteLength(encoded);
    if (bytes + incoming + Buffer.byteLength(footer) > caps.traceBytesPerFile ||
      budget.bytes + incoming + Buffer.byteLength(footer) > caps.traceBytesTotal) {
      accepting = false;
      excludedChunks.push({ events: value.length, encodedBytes: incoming });
      fail(new Error("Trace collection exceeded its frozen byte cap"));
      return;
    }
    try {
      fs.writeSync(descriptor, encoded);
      bytes += incoming;
      budget.bytes += incoming;
      for (const event of value) events.push(event);
    } catch (error) { accepting = false; fail(error); }
  };
  const finished = receipt => { complete = receipt; resolveComplete(receipt); };
  const usage = receipt => bufferUsage.push(receipt);
  cdp.on("Tracing.dataCollected", collected);
  cdp.on("Tracing.tracingComplete", finished);
  cdp.on("Tracing.bufferUsage", usage);

  return {
    events,
    async stop() {
      stopping ||= (async () => { await cdp.send("Tracing.end"); return completion; })();
      return stopping;
    },
    finish() {
      if (!closed) {
        accepting = false;
        cdp.off("Tracing.dataCollected", collected);
        cdp.off("Tracing.tracingComplete", finished);
        cdp.off("Tracing.bufferUsage", usage);
        try {
          fs.writeSync(descriptor, footer);
          bytes += Buffer.byteLength(footer);
          budget.bytes += Buffer.byteLength(footer);
        } finally { fs.closeSync(descriptor); closed = true; }
      }
      return {
        bytes, events: events.length, complete: Boolean(complete), completion: complete,
        excludedChunks, bufferUsage,
        usable: Boolean(complete) && complete.dataLossOccurred !== true && excludedChunks.length === 0
      };
    }
  };
}
