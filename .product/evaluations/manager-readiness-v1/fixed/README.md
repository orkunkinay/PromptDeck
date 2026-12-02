# Manager readiness fixed suite v1

Frozen before the O75 comparison using the [three discovery paths](../../manager-readiness-discovery-v1/). Actual saved data and runtime handlers stay in place. A wrapper holds one real populated initial list reply, or supplies one explicit initial rejection. All other replies pass through. A normal true-empty case uses actual stored custom settings.

The first group at 1280 × 900 requires visible and accessible loading feedback, no first-prompt/search-miss claims and no speculative empty hero creation action while a real two-record reply remains held. The existing sidebar New action is not prohibited. Releasing the exact reply must show both actual fixture rows. A deliberately nonmatching Search value must then show the genuine no-result state. A role status or busy region containing visible loading/reading text supplies programmatic feedback without assuming screen-reader speech.

The second group opens directly at 640 × 600 and injects one initial list-read rejection. It requires a visible programmatic read notice, a visible enabled Retry in the initial viewport, and actual Tab traversal from the Search field to Retry followed by Enter. This is headless browser-protocol keyboard input, without physical device/window control. The Retry must cause one fresh actual successful list read, recover both records, preserve all saved state and issue no mutation or automatic page reload. Unhandled read errors fail. Absent Retry is recorded as a product result; it is not awaited as an infrastructure fault. A separate ordinary browser reload remains a positive control and does not satisfy the required product Retry.

The third group confirms an actually empty store and saved `::` before normal rendering. It requires appropriate empty-state guidance without a blank-query search-miss claim, the actual confirmed trigger in visible/accessibility state, and the existing main New action. New must create only an unsaved stage with an empty body, preserving zero saved prompts and exact preferences. A disabled or missing creation action fails.

Each rejected/held case compares independently read actual prompts and preferences. Mutable commands are traced from actual options messages; validation reads use the original bound native sender. All main-realm clipboard read/write APIs, legacy commands and DOM clipboard events are blocked before product code and required to remain unused. These options-only cases do not exercise provider/content pages.

```sh
node .product/evaluations/manager-readiness-v1/fixed/run.mjs SOURCE FULL_REVISION OUTPUT.json EXPECTED_OPTIONS_SHA256
```

The source's expected options hash is checked before explicit headless Chromium launch. The baseline is accepted O74 `bd5bdd1fc8c417160d14cc17d09dccb6a16560b5`, options `options-D_Z9ltMS.js` SHA-256 `8ddbc7b94f435843a08b1bfc585eb5834104a798fbf0135cf7d11f5613c7a197`. The runner creates three screenshots in `OUTPUT.json.artifacts/` and retains every predicate and actual response.

Preparation includes a syntax check only. No baseline or candidate was launched before this freeze. All test records, profile files and browser tabs are owned synthetic fixtures, removed in `finally`. No authenticated profile, real prompt data, native app/window, physical keyboard/mouse/focus control, OS clipboard or remote service is used. The hold and rejection establish controlled state boundaries rather than natural timing or failure frequency. Human discovery, satisfaction, cognition, natural incidence and assistive-technology speech remain unmeasured. Independent later-refresh, retained-input and repeated-failure cases remain outside these three fixed groups.

## Frozen baseline and accessibility refinement

The [first baseline](baseline-first.json) on exact accepted O74 completes the three groups at 0/3 and 15/29. It has no loading state or truthful pending/failure claims, and no product Retry. The absent Retry is recorded as a product failure without a tool timeout. Actual records and settings remain exact; release, true search miss, separate browser reload and empty-library New controls work. The confirmed empty hero still shows `;;` despite saved `::`. All owned resources close.

The initial accessibility predicate searched the whole page for `::`, so the sidebar textbox incorrectly satisfied it. Before any candidate run, the [narrower frozen audit](hero-cue-audit.mjs) targets the main-region **code** role. The already captured raw accessibility tree contains hero `code: ;;`, so it supports an offline rescore to **0/3 and 14/29**. [Corrected baseline](baseline.json) · [Exact refinement receipt](accessibility-refinement.json) · [Original executed observer](run-first-accessibility.mjs)

Only this predicate interpretation changes. Original field measurements, tree, scenarios, actions and every other check stay intact. No baseline browser rerun occurred. Future candidate runs use the same narrower code-role predicate. The raw baseline retains its original executed-runner hash, and the rescore separately records the revised scoring-runner and audit-module hashes.

## First executed candidate

The [first executed candidate](candidate-first.json) at `9578468d9f36633853287e93033fe1bd29e6dc9c`, options SHA-256 `fba1265cc1a371723680a0be8d298cd0f84073cb1bda45950a142ce020665e27`, passes **3/3 groups and 29/29 checks**. Loading is programmatic and truthful while the actual two-record reply is held; release and the true search miss retain expected behavior.

The rejected-read notice and enabled Retry are visible at 640 × 600. Actual Tab traversal from Search reaches New, then Retry. Enter invokes exactly one additional real list read and restores both records with no mutation, automatic navigation or unhandled error. The separately labelled browser reload still runs afterward as a positive control. Confirmed empty guidance exposes the actual `::` hero code role, and existing New creates only an unsaved empty draft. [Paired source/scoring/keyboard receipt](candidate-first-provenance.json)

The actual [held](candidate-first-held.png), [narrow rejection](candidate-first-rejected.png) and [confirmed empty](candidate-first-empty.png) screenshots remain preserved. This run uses the frozen narrowed accessibility predicate applied to the original raw baseline. No other criterion changes, observer repairs or retries occurred. The earlier source-reviewed prototype was not launched. Every owned headless browser/profile closed, with zero clipboard attempts. Independent and source acceptance remain separate.
