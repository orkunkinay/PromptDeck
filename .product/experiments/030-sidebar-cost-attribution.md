# 030. Attribute the cost of revealing a large prompt library

## Research question

Which part of the current 5,000-row reveal consumes the most browser time?
The rejected containment experiment missed its latency thresholds at every
viewport and exposed a scroll-range mismatch with larger text. It left the
relative cost of search, React and DOM work, garbage collection, style,
layout and paint unresolved. The manager creates a button and SVG for every
match and sorts the complete result set. Manager updates can also render
the selected editor and version rail. The fixed library has one version per
prompt to avoid the cost of comparing two different versions.
[Earlier experiment](014-sidebar-rendering.md)

## Preregistered measurement

The recipe and its decision gate were recorded in `91f9f97` before the trace.

Use the original 014 fixture and verify every result's order. Measure core
search for broad and empty queries at 100 and 5,000 records, with five samples
after one warmup. These measurements include scoring, filtering and sorting.

Use the isolated production artifact at 1,280 × 900 with one disposable
profile per size. Run 100 rows first, then 5,000. At each size, measure an
untraced broad reveal, traced broad and empty reveals, and a final untraced
broad reveal. Allow up to two traces, four traced positive intervals, 60
seconds, 20 MiB of trace events and five seconds per operation. Stop on errors,
caps or absolute trace-to-reference variance above 20% of the two untraced
neighbors' mean. Preserve partial data. The fixed 014 fresh-profile latency
benchmark still applies to a future product change.

Mark the actual input and the expected DOM count followed by two animation
frames. Record automation elapsed time and the measured input value. Attribute
main-thread self-time or interval union to scripting, garbage collection,
style, layout and paint. Keep nested tasks, idle time and compositor work
separate. Production React 18 lacks enabled profiler timings. Sampled stacks
can suggest source mechanisms. Exact render and commit durations are unavailable
with this build. A diagnostic build would require a separate protocol.
[Measurement recipe](../evaluations/sidebar-cost-attribution-v1/) ·
[Chrome Performance reference](https://developer.chrome.com/docs/devtools/performance/reference/) ·
[React Profiler](https://react.dev/reference/react/Profiler)

A useful diagnosis requires complete count and order, variance within 20%,
and one consistent plurality accounting for at least 30% of main-thread busy
self-time in both 5,000-row traces. It also needs a source mechanism that can
support a small, reversible follow-up. Otherwise stop as inconclusive. This
iteration leaves the product and the fixed 014 performance, geometry and
keyboard criteria unchanged.

## Observation and decision

**Inconclusive.** The fixed gate stopped the recipe after the 100-row run.
All four 100-row count and order checks passed. The untraced broad reveals
measured 24.638 ms and 64.740 ms. The traced broad reveal measured 23.249 ms,
47.98% below the untraced mean and outside the allowed range. The reference
spread prevents a causal interpretation. No 5,000-row browser trace ran.
[Trace summary](../evaluations/sidebar-cost-attribution-v1/trace-results.json) ·
[Raw trace](../evaluations/sidebar-cost-attribution-v1/trace-100.json) ·
[Independent audit](../evaluations/sidebar-cost-attribution-v1/independent-audit.json)

The 5,000-record core search medians were 0.949 ms for the broad query and
0.218 ms for the empty query. These warmed Node timings measure only this
fixture's shared search cost. Browser scripting, layout and paint shares
remain unknown. Exact React commit time remains unmeasured.
[Core results](../evaluations/sidebar-cost-attribution-v1/core-baseline.json)

The production source was `10cc103d66902d94965ef51d0ce76d9d22e9d6b5`. The trace
recipe used Playwright Chromium executable 1228 and ran for 2.461 seconds.
The event JSON occupied 140,228 bytes. The summary omitted the browser version
string. The traced manifest SHA-256 was
`2f0f61be5bb9f53e54cfd443cbfceb3a88c5b7c37774466e981e4829d6c37ad9`.
The browser options bundle SHA-256 was
`43e013c100d1559c7c91809b6e477601b2cba1ea1ad1798f7ed3a97331a40361`.
Core search ran on Node 24.18.0. Token and cost totals were unavailable.

## Learning

A single fixed-order pair of short, two-animation-frame references can vary
enough to block a more expensive measurement. Repeated mounts, cache warmth,
scheduling and trace completion could all influence the neighbors. A separate
methodology experiment could preregister counterbalanced repeated references
and a stable reference floor. The stopped result and original 014 thresholds
remain available. The next product opportunity is the verified export fidelity
problem. [Export discovery](../evaluations/saved-export-discovery-v1/)
