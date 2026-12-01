# 032 — Avoid recomputing unchanged version comparisons

Status **Accepted** at `ae4a8b3b8195cc9c529ddeb52cc61b80e94f3ed3`.

## Hypothesis and boundary

Current VersionRail calls diffLines(left,right) on every render. Parent query/settings/status updates can rerender it even when selected content strings are unchanged.012removed identical-input quadratic work; unequal3000line comparisons retain quadratic DP. Reusing the exact result while BOTH selected content strings stay unchanged may improve unrelated search responsiveness without changing any diff algorithm or tie semantics.

This is source-backed avoidable work, not yet demonstrated user harm. Users with one short version already have the equality fast path. Long multi-version frequency is unknown. Baseline must establish real repeated calls AND actual user-path delay before implementation. If it fails, retain observation and consider a first-time capture/save/reuse journey instead.

## Fixed baseline design

[Recipe and runners](../evaluations/version-diff-reuse-v1/README.md). Frozen100line activity fixture and3000line one-middle-edit task fixture. Exclusive slot only after031exact verification; source/dist/tool hashes recorded before measuring. No timing or browser work during preparation.

Pure real diff:3000equal/unequal, one warmup+five measured calls, full exact rows/hash. Deterministic component observer wraps the actual existing diff in a TEMPORARY evaluation bundle, recording content-pair calls and complete DOM rows; no production edits or count timing claim. Ordinary parent rerender, new-object usage/label, same-ID content, selector/default/restore/delete controls are fixed.

Actual production manager:one3000line/two-version prompt,1280×900, fixed ABBA(equal/unequal/unequal/equal) sequence, five-character search task each block, delivered query and unchanged selected pair/full rowhash verified. Repeated equal references at the SAME scale reduce warm-order confounding without repeating030trace design. Measure automation-through-two-rAF, not compositor/human time. Usage refresh/rail-label controls record actual semantics.60second total watchdog/8second operation limit. One bounded run; no reruns to obtain desired timing. No traces,100row timing tier or broad CPU attribution.

## Go/no-go criteria fixed before baseline

Proceed to a separate implementation decision only if component observer demonstrates repeated REAL diff calls for identical selected strings, BOTH unequal task samples>=50ms and unequal median exceeds equal median by>=20ms. Two samples are a bounded diagnostic, not a population estimate; retain them all and disclose fixed order. If conditions fail or UI pair changes unexpectedly, end as observation/defer without memoization.

## Candidate acceptance if authorized later

- Cache only by actual left/right CONTENT STRINGS; not prompt identity,version IDs,labels or timestamps. Initial calculation and changed either string recompute; unchanged strings do not. Same-ID minor content edits must invalidate correctly.
- Complete exact diff row type/text/order matches frozen real output. Preserve012fixed computation/independent150pairs and all current algorithm semantics. No algorithm replacement,prefix/suffix trimming or render cap.
- Unequal search-task median improves>=25%; equal-reference median regresses<=20ms on same controlled runner. Input/query,selected pair,rowcount and fullhash remain identical. Passing count alone is not performance improvement. No claim this improves5000row014reveal.
- Version selectors and local rail label/default/restore/delete keep existing behavior, including deliberate selector resets on genuine prompt changes. Test changed left and right independently, same-ID edits, switching selected prompt and repeated lines. Keep full version history and default selection valid.
- Preserve dirty editor/rail ownership,024atomic saves,025/029recovery and031export semantics. A memo cache is advisory calculation reuse; do not turn it into persisted state or a stale authoring baseline. Existing save/usage/navigation behavior remains observable.
- Focused tests, typecheck, build/package/smoke, unchanged 012 comparison checks, fixed v1 and independent actual-manager validation pass. Original 014 files and thresholds remain intact, but its historical 25%/500ms improvement bar is not a 032 target and its full 5,000-row timing suite is not required efficacy evidence for this scoped cache. Preserve relevant manager row/order/navigation parity without claiming large-library improvement. Independent reviewer challenges content dependencies and real source mapping of call observer. No changes to oldbenchmarks or threshold reinterpretation.

## Decision and resources

Product management owns go/no-go, final acceptance and the product ledger. Revert scoped memo change on failure if one is authorized later; keep original evidence. Preparation adds only new032files. No dependencies,accounts,telemetry,backend or data migrations. Token/monetary costs unavailable unless supplied externally. Report timings,callcounts,fullrowhashes,artifact identity,limits and inconclusive outcomes separately.

A cache appears lower risk than replacing DP because it preserves computation results. It still needs harm evidence. Immediate first-time New Prompt persists a blank record before editing, which may deserve an observation cycle but is not proven friction here. Do not manufacture a memoization improvement simply because the code is easy to change.

## Results and decision

The version rail now reuses the diff until either compared string changes.
The existing algorithm and version controls remain in use. In the instrumented
component, parent, usage and label renders made zero additional calls for the
same pair. Initial calculation, selector changes and an edited string retaining
its version ID still recalculated the comparison. Full output matched across
the component, browser and Node runs. [Fixed comparison](../evaluations/version-diff-reuse-v1/comparison.json)

| Five-character Chromium search | Baseline median | Candidate median |
| --- | ---: | ---: |
| 3,000-line unequal comparison | 608.19 ms | 29.91 ms |
| 3,000-line equal reference | 65.99 ms | 65.27 ms |

The unequal task improved 95.08% in the fixed fixture. The two equal candidate
samples were 103.31 ms and 27.23 ms, so its median conceals substantial spread.
These are two samples per condition on one machine with one selected prompt.
A first or changed unequal comparison still runs the original calculation.
The large-library bottleneck from 014 and 030 remains unresolved.

Independent Chromium checks passed **12/12** on both builds, with identical
complete rows for repeated lines, same-ID edits on either side, selectors,
prompt switching, usage, default, restore and delete. The first independent
run read two post-action fields before settling. Its raw results remain
available alongside the corrected observer. [Independent review](../evaluations/version-diff-reuse-v1/independent-review.md)

The exact build passed 225 units, 12 Chromium smoke tests, both typechecks,
production browser build and package policy, CLI and VS Code builds. Six
optional IndexedDB tests were skipped. The 012 browser replay retained all
18 exact row counts, and the shared comparison source is byte-identical to
the version accepted in 012. The 024, 025, 029 and 031 product checks passed
1/1, 6/6, 9/9 and 12/12 respectively. Fixed v1 remained search 9/10, CLI 4/4
and browser 6/6.

## Baseline result and implementation gate

**Go criteria met; implementation still requires product-management decision.** Exact audited031final revision `72b6759686dc6d9ec6373357985b2fefbca7a6fb`, exclusive slot, browser closed/profile removed. [Frozen baseline records](../evaluations/version-diff-reuse-v1/README.md) retain all full rows losslessly. Initial activity bundling infrastructure failure is preserved; its runner dependency externalization was repaired without changing fixture or product. The production/browser and pure compute runs were not repeated.

Activity observer confirms same contentpair diff calls on unrelated renders. Actual3000line unequal five-character search samples618.858/597.525ms versus repeated equal references78.001/53.970ms; all pairs/full rowhashes preserved. Both unequal>=50ms and median gap542.206ms clear registered harm gate. Pure unequal compute median133.353ms provides supporting mechanism, not subtractable browser attribution. Candidate must still demonstrate its own25%gain and exact parity independently.

Artifact SHA256: options-B29LNZTO.js `e28a016ebf6a99249f871069795d9c9e76055f8e554aaf80ee045bdb84084716`; manifest `2f0f61be5bb9f53e54cfd443cbfceb3a88c5b7c37774466e981e4829d6c37ad9`. Chromium149.0.7827.55/Node24.18.0. Small baseline completed within runner watchdog; precise wall/resource aggregates were not instrumented, and no monetary/token estimate is invented. No product change or ledger update in this baseline commit.
