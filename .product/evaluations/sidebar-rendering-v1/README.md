# Sidebar rendering v1

This suite measures the current browser manager's metadata results and empty-query list. It uses 100 and 5,000 synthetic prompts with at least 4,096 characters in the saved default content. All titles share the Synthetic prompt prefix, so a normal metadata query returns the complete library.

Build the source revision in an isolated checkout, then run the rendering and keyboard probes.

```sh
PROMPTDECK_EVAL_COMMIT=<full-source-commit> node .product/evaluations/sidebar-rendering-v1/run.mjs /path/to/dist /tmp/sidebar-rendering.json
node .product/evaluations/sidebar-rendering-v1/keyboard.mjs /path/to/dist /tmp/sidebar-keyboard.json
```

Each rendering condition has three fresh browser profiles. The viewport conditions are 1,280 × 900, 1,280 × 720 and 640 × 800 for 5,000 rows, with a 100-row control at 1,280 × 900. The page first receives the synthetic library. Each measured reveal begins after an impossible query has emptied the visible list, then fills the broad metadata query. Two additional reveal cycles represent warm behavior. An empty-query reveal is measured separately.

Timing starts immediately before Playwright fill, waits for the expected DOM row count and two requestAnimationFrame callbacks. This measures automation, search, reconciliation, layout and two paint opportunities. It is a reproducible browser responsiveness proxy, with compositor completion and human experience outside its scope. Browser CPU and memory are also unmeasured.

The probe checks all row IDs in order, real Tab/Shift+Tab events, a far-row Tab and Enter action, the selected attribute, scroll range, row geometry, accessible role/name and saved text. The additional keyboard probe explicitly selects the first, middle and final rows in sequence at desktop and narrow widths. That transition removes ambiguity from a final-row selection that could match the initially selected prompt.

The baseline source is bd59d28. The 5,000-row list takes roughly 592–708 ms to reveal in fresh profiles. Measured rows are 60 CSS pixels tall, with 20 pixels of vertical padding and a 40-pixel content box. The total scroll height is 320,044 pixels across all three viewports and remains stable when the final row is reached. All row-order, keyboard, geometry and selection controls pass. Screenshots preserve the final selected row at each condition. [Baseline](baseline.json) · [Sequential keyboard baseline](keyboard-baseline.json)

Run a candidate with identical fixture and scenario hashes in an exclusive latency window. Keep broad-query correctness and responsiveness as separate assertions. Preserve every row, accessibility name, keyboard target and saved selection when evaluating a rendering change. Native screen-reader behavior requires separate verification.

The keyboard supplement installs its library through the runtime repository and compares the editor with the resulting saved records. Repository normalization truncates longer titles to the supported length, so comparing with the original unnormalized fixture title would misidentify a successful selection as a failure. The rendering setup directly installs long legacy rows to stress truncation and geometry. Both data paths are stated explicitly.

Candidate9fb1e70 was reverted after its latency guard failed at every large-library viewport. The full row-order, geometry and keyboard checks passed. Run review.mjs to recompute threshold results from the frozen baseline and candidate files. It uses the arithmetic mean of the middle pair for an even-size warm sample set. The result reports failure without replacing raw observations or changing the fixture.

The candidate screenshots preserve the focused tail row after all measured queries. They document visual continuity in this synthetic fixture. The rejected performance outcome remains the decision criterion.

Independent basic checks passed 27/27 on both builds. Raw larger-font ranges reveal a cross-build discrepancy that those per-build dimension checks did not assert: 24,055 pixels before containment versus 23,345 or 23,405 pixels after it. Preserve both the basic outcomes and this failed range comparison when designing another experiment. [Independent observations](independent.json)
