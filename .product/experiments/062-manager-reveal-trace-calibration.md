# 062. Calibrate a manager rendering cost trace

Observed and deferred. The calibration stopped before testing 5,000 rows.

## Research question

Can a browser-native input timing boundary give a stable enough trace to distinguish broad scripting, style, layout and paint work during a complete large-library reveal? Retrieve a diagnostic answer before revisiting remembered-body retrieval or manager list rendering.

Cycle 011 recovered remembered phrases but a fresh common phrase exceeded the full-result latency guard. Cycle 014's CSS change fell short of its timing target and exposed a text-size geometry issue. Cycle 030 stopped before a 5,000-row trace because the two short 100-row references varied from 24.6 to 64.7 ms under the older automation and two-frame timing boundary. Its search timing and partial trace are preserved. [Remembered content](011-remembered-content.md) · [Sidebar rendering](014-sidebar-rendering.md) · [Cost attribution](030-sidebar-cost-attribution.md)

## Hypothesis and challenge

Measure the actual input event through complete DOM rows inside the same renderer. Keep subsequent animation-frame time and outer automation elapsed time as separate observations. Alternate traced and ordinary fresh runs within each library size. This may reduce the reference variability that prevented a large diagnostic in cycle 030.

A production trace groups browser work and can show exclusive time by category. Its scripting includes the application around the list and other work in that renderer. Avoid equating scripting with React commit, row-specific code or the search implementation. Two animation frames are a paint opportunity. Display presentation and human task time remain unmeasured. [Chrome performance reference](https://developer.chrome.com/docs/devtools/performance/reference/)

## Comparison to freeze before running

1. Reuse the exact earlier synthetic fixture and complete result-order check. Verify the current built manager bundle, browser version and fixture hashes. Start with an observed no-result state, check the actual broad query and verify all expected commands outside the timed interval.
2. Run repeated fresh 100-row and 5,000-row observations at 1,280 by 900 CSS pixels, with both traced and ordinary runs in counterbalanced order. Keep the 100-row range check ahead of interpreting the larger trace. Declare operation, trace and total resource caps before launch. Keep complete first observations and all incomplete outcomes.
3. Use non-overlapping renderer intervals. Report scripting, garbage collection, style, layout, paint, other work and unattributed time separately. Report trace overhead and reference stability before making a claim about which category dominates. Independent review checks markers, data loss, result order, arithmetic and interpretation.
4. Preserve cycle 030's stopped result and the original 011 and 014 product acceptance thresholds. A diagnostic run can support a later hypothesis or remain inconclusive. It cannot accept a rendering or retrieval change.

## Results and decision

All four fresh 100-row runs preserved exact query, row count and order. Both traced captures completed without reported data loss. The ordinary input-to-rows samples were 22.8 and 2.2 ms. Their 20.6 ms spread exceeded the preregistered 20 ms tolerance. The traced samples were 2.1 and 2.4 ms. They met the absolute trace-to-reference tolerance while differing by more than 80% from the ordinary mean. The driver stopped at this gate. No large-library timing or attribution was recorded.

The trace categories were also insufficient for attribution. Unknown work accounted for about 99.6% and 99.7% of captured busy time before the rows marker, primarily `v8.callFunction`. Unknown work remained about 43% of each combined interval. A 13.2 ms observer interval appeared in the slower ordinary run. That observation alone cannot explain the difference. Preserve the frozen category decisions and capture a documented name map prospectively if a later diagnostic merits its cost.

The measured sequence took 4.56 seconds and retained 22,827 trace bytes. All owned browser and server resources closed. The exact results and original trace data remain available. The current product and the 011 and 014 performance thresholds remain unchanged.

[First execution and provenance](../evaluations/manager-render-diagnosis-v1/first-measurement.json) · [Independent result audit](../evaluations/manager-render-diagnosis-v1/independent-first-results-review.md)
