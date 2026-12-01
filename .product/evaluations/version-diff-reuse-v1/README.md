# Unchanged version comparison work v1

The fixed library contains one prompt with 3,000 lines and a single edit in
its second version. Run the three probes against an isolated tracked build.
The browser timing needs a slot free from other builds and browser activity.

```sh
node .product/evaluations/version-diff-reuse-v1/compute.mjs SOURCE REVISION > /tmp/compare-compute.json
node .product/evaluations/version-diff-reuse-v1/activity.mjs SOURCE REVISION > /tmp/compare-activity.json
node .product/evaluations/version-diff-reuse-v1/browser.mjs PRODUCTION_DIST REVISION > /tmp/compare-browser.json
node .product/evaluations/version-diff-reuse-v1/check.mjs /tmp/compare-browser.json /tmp/compare-activity.json /tmp/compare-compute.json
```

Compute records five samples after a warmup and keeps every diff row. Activity
wraps the actual calculation in a temporary component bundle. It counts calls
for a small fixture and compares the rendered result. The production browser
uses a 1,280 × 900 viewport and equal, unequal, unequal and equal blocks. It
measures typing five characters into search, delivered input and two animation
frames. Each block verifies the selected pair and complete diff rows. Usage
refresh and version label controls follow. Each browser operation has an
8-second limit, with a 60-second budget for the whole run.

The baseline qualifies when unchanged strings cause repeated calculations,
both unequal tasks reach 50 ms, and their median exceeds the equal median by
20 ms. Acceptance requires full semantic parity, zero additional calculations
for unchanged strings, recomputation on changed strings, at least 25% lower
unequal median, and at most 20 ms equal-reference median regression.

## Results

The frozen baseline at `72b6759` repeated each unchanged calculation. The
unequal tasks took 618.86 and 597.52 ms, with equal references at 78.00 and
53.97 ms. The activity driver initially failed to import lucide through an ESM
bundle. Externalizing the existing dependency repaired the observer without
changing the fixture or product. [Original error](activity-initial-error.txt) ·
[Frozen browser baseline](browser-baseline.json)

Final `ae4a8b3` met all registered checks and preserves exact rows across the
browser, component and Node probes. The complete rows are retained losslessly
in the browser and compute `.full.json.gz` files. Summary JSON omits those
arrays and links to their archives. [Checked comparison](comparison.json) ·
[Browser candidate](browser-candidate.json) · [Independent review](independent-review.md) ·
[Integrated verification](verification.json)

The browser samples include automation and two paint opportunities on one
machine. They describe the five-character task with a comparison already open.
There are two samples of each condition. The method does not isolate renderer
causes or estimate human time. The 012 comparison and 014 large-library
fixtures remain available under their original evaluation contracts.
