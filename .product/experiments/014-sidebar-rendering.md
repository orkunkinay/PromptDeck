# 014. Reduce the rendering cost of complete prompt result lists

## Preregistered hypothesis

The browser manager can defer offscreen row rendering while keeping every matching prompt in its document and focus sequence. If a small CSS containment change reduces current large-library reveal time with stable geometry, it creates useful performance headroom without changing retrieval semantics.

## Baseline and return on effort

Cycle 011 retrieved remembered phrases correctly but was deferred when a fresh 4,988-result render crossed its 500 ms limit. That is motivation for investigating list rendering. Its content-search candidate remains reverted.

The current manager already returns 5,000 rows for an ordinary metadata prefix or an empty query. In the frozen current-source fixture, fresh broad-query reveal times were 674.909, 591.606 and 666.718 ms at 1,280 × 900; 708.476, 624.331 and 695.945 ms at 1,280 × 720; and 670.973, 657.976 and 592.621 ms at 640 × 800. Warm reveals were about 575–883 ms. The 100-row control took about 18–25 ms in fresh profiles. [Fixed browser baseline](../evaluations/sidebar-rendering-v1/)

A one-rule rendering experiment has a plausible return because this is an existing browsing path and the dominant workload has thousands of offscreen rows. A result cap would change what users can reach. Preserve complete results while testing whether native rendering containment is sufficient. If the browser still spends most time reconciling React nodes, a small CSS change may have little value. Reject or record an observation if meaningful headroom is absent.

## Candidate and constraints

Consider content-visibility: auto on each result row, with intrinsic block sizing based on the measured content box. The baseline button height is 60 CSS pixels, including 20 pixels of vertical padding, so its content box is 40 pixels. Tailwind's current child line heights and gap add to 2.5 rem. An intrinsic content estimate should follow those dimensions and remember actual rendered sizes. Check zoom/font changes rather than assuming a fixed pixel estimate stays accurate.

Browser documentation describes offscreen content remaining in the DOM and accessibility tree under auto, and intrinsic size estimates stabilizing layout before actual rendering. Those are capabilities to verify in PromptDeck's controls. They do not establish end-to-end accessibility. [Content visibility](https://web.dev/articles/content-visibility) · [Intrinsic sizing](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/contain-intrinsic-size)

## Fixed acceptance criteria

- Keep every result row, ID and order for metadata and empty queries. Preserve shared search scores and all command/insertion contracts.
- At each 5,000-row viewport condition, reduce the median fresh reveal and median warm reveal by at least 25 percent against the frozen baseline. Every registered fresh broad reveal must complete within 500 ms. A single favorable warm run cannot replace a failing fresh result.
- Preserve the 100-row control's median reveal within 25 ms of baseline. Record empty-query timings and require the same 500 ms bound at 5,000 rows.
- Preserve a 60-pixel outer row and 40-pixel content box under the baseline font settings. Total scroll range may vary by at most 64 CSS pixels from baseline, and the final row must remain reachable without a persistent scroll jump. Check desktop, short-window and narrow layouts. Add a larger-font or browser-zoom holdout with appropriate measured dimensions.
- All original row-order and sequential first/middle/final selection checks pass. Real Tab and Shift+Tab move to adjacent rows, and focusing an offscreen row scrolls it into view. Enter selects the intended saved prompt and exact content. The selection marker and focus ring stay visible.
- Offscreen rows expose their accessible role and name and become visible when focused. Check repeated titles, long truncated titles and special characters in an independently authored library. Browser find or equivalent browser accessibility navigation must still reach a later row.
- Record screenshots at the tail and after returning to the head. Preserve the existing narrow-window workspace disclosure and normal editor access. Keep horizontal overflow absent.
- Typecheck, build, relevant existing tests, package policy and independent actual-interface review pass. Keep the fixture and scenarios frozen. Report result correctness, latency and measurement limits separately.

## Measurement and decision

The fixed runner measures from before filling the query through the complete expected row count and two animation frames. It includes tool overhead and two paint opportunities, without claiming compositor presentation or human completion time. Three fresh profiles per condition prevent a warmed sequence from concealing the original large-result problem. A reviewer should compare the same fixture in an exclusive latency window and inspect an independent semantic/geometry holdout.

Accept only if the improvement clears the measured headroom and behavior criteria. Revise or reject if sizing, keyboard access, names, scrolling or saved selection regress, or if fresh results remain above 500 ms. If improvement is too small for the added CSS behavior, retain the measurements and end as an observation. Any future attempt to restore remembered-phrase retrieval requires its own decision using cycle 011's retained cost evidence.

Reverse the scoped rendering commit to roll back. This experiment needs no persistent data or storage format change, background service or new dependency.

## Results and decision

**Rejected and deferred.** The candidate `9fb1e70` added per-row content visibility and a remembered 2.5 rem intrinsic content height. It preserved the measured row geometry, full result order and keyboard behavior. It missed the original headroom criteria in every 5,000-row viewport. The CSS was reverted in `a31e398`.

| Viewport, 5,000 rows | Baseline fresh median | Candidate fresh median | Fresh gain | Warm gain |
| --- | ---: | ---: | ---: | ---: |
| 1,280 × 900 | 666.718 ms | 574.131 ms | 13.89% | 9.10% |
| 1,280 × 720 | 695.945 ms | 574.264 ms | 17.48% | 19.70% |
| 640 × 800 | 657.976 ms | 503.604 ms | 23.46% | 17.22% |

The registered minimum gain was 25 percent for both fresh and warm medians at every large-library condition. Eight of nine candidate fresh reveals and five of nine empty-query reveals exceeded 500 ms. The 100-row control stayed within its guard. The independent raw audit agreed with rejection, so additional large performance runs were unnecessary. [Raw candidate](../evaluations/sidebar-rendering-v1/candidate.json) · [Guard comparison](../evaluations/sidebar-rendering-v1/first-candidate-review.json)

All twelve profile observations preserved complete result order, adjacent Tab behavior, the far-row selection marker, exact 60-pixel row height, 40-pixel content height and stable scroll range. The separate six sequential first/middle/final keyboard checks passed. Baseline and candidate tail screenshots show the focused selected row. Typecheck, nine focused manager tests and the isolated production build passed. Typecheck also passed after the source revert. [Keyboard results](../evaluations/sidebar-rendering-v1/keyboard-candidate.json) · [Screenshots](../evaluations/sidebar-rendering-v1/candidate-screenshots/)

## Learning and remaining question

A native rendering hint produced some timing improvement, but the original acceptance thresholds still failed. Node creation, style computation, layout and React reconciliation are plausible remaining costs. Trace attribution remains unmeasured. The evidence supports deferring the CSS change and collecting a narrower cost trace before a larger list architecture experiment.

The comparison script uses the mean of the two middle values for each six-sample warm median. An initial temporary summary used the upper middle value. The committed comparison corrected that calculation before decision recording. Every large condition fails either calculation.

Cycle 011's remembered-content candidate remains reverted. Future work should preserve these measured failures and require a separately registered experiment before changing rendering structure or retrieval behavior.

## Independent geometry challenge

A separate 300-row library passed 27 basic assertions on both builds, including repeated/long names, accessible offscreen controls and sequential selection. Those per-build assertions checked the visible larger-font row size and preserved their raw range measurements. Comparing the builds exposed another limitation. With a 20-pixel root font, visible rows measured the intended 75-pixel outer and 50-pixel content heights, but the candidate's total scroll range was 23,345 pixels at desktop and 23,405 pixels at narrow width. The baseline was 24,055 pixels in both conditions. At the original font size, both builds had the same 19,244-pixel range.

The 650–710-pixel larger-font discrepancy adds a geometry reason to defer the remembered-size approach. Stale remembered offscreen dimensions after a font change are a plausible mechanism. The experiment did not isolate that mechanism. Preserve the raw range observation alongside the basic pass counts. [Independent evidence](../evaluations/sidebar-rendering-v1/independent.json)
