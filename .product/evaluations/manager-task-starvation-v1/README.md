# Manager repeating-task delay diagnostic

Preparation only, frozen before launch. Exact source is accepted O76 `8e145e9f0dad71d3bc6882f2d78aa9e435d81a50`, archive `/tmp/promptdeck-076-accepted-Yg3djL`. The protocol pins options HTML/JS/CSS and existing 4 KiB fixture-generator hashes; the runner also retains a complete archive manifest and observer/helper/realized-fixture hashes. No build or product/ledger change is included.

Four fresh actual MV3 profiles run sequentially in100/5000/5000/100 order at1280×900. Real runtime replacement seeds only owned prompts, saves neutral light-theme settings, and reloads. The initial complete list has therefore been mounted once before the measured zero-to-broad reveal; fresh profile does not mean first-ever React row allocation. This setup is explicit and comparable across sizes. A real trusted fill establishes zero matches. A second trusted fill supplies `Synthetic prompt`; exact input/caret/trust is captured at the event boundary.

A page-local16ms setInterval only appends performance.now timestamps. Pre/post idle windows are500ms each, retaining window bounds and timestamps. At least20 callbacks and no gap above50ms are required. Visibility is recorded in idle receipts and throughout the operation; a nonvisible page invalidates interpretation. Chromium's actual command line, browser version and configured launch arguments are retained so timer-throttling context can be checked. No Worker or modified CSP is needed.

The mutation observer watches only direct children of the stable row owner. Its readiness check reads childElementCount and first/last element tags in O(1), then marks **count-ready**, disconnects and observes two animation frames separately. Count-ready is not exact-ID-ready, editor commit, paint completion or display presentation. Full expected command order/count and selected saved title/command/body/default content are independently validated after both the timing and post-idle windows. Exact expected order comes from sorting the separately generated fixture, not observed DOM order.

Primary result is the largest complete callback-to-callback interval with positive overlap against input→count-ready, including the interval that reaches the first callback after count-ready. Report whole gap, overlap duration, endpoint timestamps and all callback timestamps; thresholds use the **whole gap**, not overlap-only duration. Input→count-ready, count-ready→two-frame and outer automation durations are separate descriptive bounds. Neither timer gaps nor these marks establish INP, CPU utilization, React attribution, paint latency or human task time. Optional CDP task/heap counters are deliberately omitted to avoid extra measurement work and interpretation.

The decision requires all four profiles valid and both large maximum operation gaps strictly greater than100ms and twice the largest100-row maximum. Otherwise do not claim reproducible large-library starvation. A pre-idle failure stops further measured operations. A post-idle, result, selected-record, trust, page/network or guard failure stops and invalidates the comparison. No favorable retry and no change to experiments011/014/030/062 or their thresholds.

Host-side measurement deadline90s, browser launch at most15s bounded by remaining wall budget, broad-fill/observation deadline3s. The browser-side3s timer is only secondary: the host deadline closes owned Chromium even if renderer timers starve. Cleanup is bounded separately to5s after a stop; profile deletion is retained. One results.json is capped at1MiB, reserving4KiB for failure/cleanup metadata; a size failure preserves the previous bounded partial receipt plus fault metadata. Four runs maximum. No traces, screenshots, timing reruns or other artifacts. Missing/incomplete marks and first observer faults are retained rather than repaired by retrying.

Clipboard APIs and copy/cut/paste are denied before page scripts, using the existing helper-compatible guard contract. Existing denial verification is reused and paste is independently preflighted. Counter reset, guard identity and zero post-preflight calls are checked. Only explicit isolated headless Chromium and new owned profiles; no desktop UI, OS input/focus or actual clipboard. HTTP(S) page requests are blocked and invalidate the trial. No loopback server is needed for the extension's own manager.

```sh
node --check .product/evaluations/manager-task-starvation-v1/run.mjs
node --check .product/evaluations/manager-task-starvation-v1/observer.mjs
node .product/evaluations/manager-task-starvation-v1/check.mjs
# DO NOT LAUNCH before coordinator release after review.
node .product/evaluations/manager-task-starvation-v1/run.mjs /tmp/promptdeck-076-accepted-Yg3djL/dist 8e145e9f0dad71d3bc6882f2d78aa9e435d81a50 NEW_OUTPUT_DIRECTORY
```

Preparation checks are syntax, parsed-structure-preserving formatting and offline gate/overlap arithmetic only. Actual MV3 seeding speed, idle stability, page visibility and trusted fill/row readiness on the exact package remain unmeasured assumptions until release. A 3s stop establishes only a bounded incomplete observation. A positive result could justify a separately preregistered small list-work scheduling experiment with existing correctness/geometry safeguards; it cannot accept a product performance change or select a larger architecture.
