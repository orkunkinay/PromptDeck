# Sidebar cost attribution v1

The recipe uses the unchanged 014 generator. Each prompt has one version of at
least 4,096 characters. The selected prompt's comparison uses the existing
identical-version fast path. The probe checks the complete result count and
order.

```sh
node_modules/.bin/vite-node .product/evaluations/sidebar-cost-attribution-v1/core.mjs FROZEN_SOURCE_ROOT FULL_REVISION > /tmp/pd030-core.json
node .product/evaluations/sidebar-cost-attribution-v1/trace.mjs PRODUCTION_DIST FULL_REVISION /tmp/pd030
```

Core measures five repetitions after a warmup with broad and empty queries
at 100 and 5,000 records. It measures scoring, filtering and sorting together.
Run the browser probe in an exclusive slot. It uses two disposable profiles at
1,280 × 900, with 100 rows followed by 5,000. Each profile has an untraced broad
reveal, traced broad and empty reveals, and a final untraced broad reveal. The
input observer runs in all reveals and records the actual value. The end mark
follows the expected row count and two animation frames with automation
acknowledgment. The probe does not measure compositor presentation.

Limits are 60 seconds, 20 MiB of trace events and five seconds per operation.
Stop when the traced broad reveal differs by more than 20% in either direction
from the mean of its untraced neighbors. This guard bounds usable measurements
and can also catch reference drift. Preserve partial results and the original
014 validation criteria.

## Trace review

Open the raw JSON in Chrome DevTools Performance. Select the main renderer
thread identified by `pd030` input marks. Crop each positive query from its
input mark through the corresponding row-completion mark. Exclude the preceding
missing query. Report scripting, garbage collection, style, layout, paint,
main-thread busy union and idle time. Use self-time or interval union to avoid
double counting nested events. Track raster and compositor time separately.
Use sampled stacks or reliable source locations to support any attribution.
The production React 18 build cannot isolate an exact commit duration.

An actionable diagnosis requires complete count and order, variance within 20%,
and at least 30% of main-thread busy self-time from the same leading category in
both 5,000-row queries. It also requires a source-based, reversible hypothesis.
Core Node timings can inform that hypothesis independently of browser time.

## Frozen result

The 100-row gate stopped this run after the untraced reference pair varied
substantially. No 5,000-row browser attribution was measured. A single
fixed-order sequence does not distinguish instrumentation overhead from
scheduling or order effects. A separate preregistration is needed to compare
balanced repetitions. [Core results](core-baseline.json) ·
[Trace summary](trace-results.json) · [Raw trace](trace-100.json) ·
[Experiment record](../../experiments/030-sidebar-cost-attribution.md)
