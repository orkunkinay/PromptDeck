# 030 — Attribute large manager reveal cost before changing rendering

Status: preregistered observation; no product source changes or improvement claim.

## Research question

Is the existing5000row reveal dominated by core search/sorting, React/DOM scripting, garbage collection, style/layout or paint?014's rejected content-visibility candidate missed its fixed thresholds at every viewport and produced larger-font scroll mismatch. It did not isolate these costs. Source maps all results to full button/SVG rows; shared search scores/filter/sorts every match. Query updates can also render selected editor/VersionRail. A one-version fixture avoids confounding this question with unequal quadratic diff.

[Portable recipe](../evaluations/sidebar-cost-attribution-v1/README.md) imports original014fixture directly. Do not edit014runner,scenarios,fixtures,baseline,failedcandidate or thresholds. Freeze exact accepted source/dist hashes and tool versions before a dedicated slot; no concurrent browser/build/benchmark work. No prototype cap, virtualization, CSS containment or search modification.

## Predeclared measurement and limits

Core:100/5000record pure shared search, broad and empty, five measured samples after one warmup; preserve exact ordering hash. This includes sort and ranking, not independent sorting duration.

Browser: production artifact,1280×900,100then5000, one disposable profile each, exact one-version014library. Untraced broad-before, traced broad+empty, untraced broad-after. At mosttwo traces/fourpositive intervals;60second wall cap,20MiB aggregate event cap,5second operation timeout. Stop automatically on cap/error or absolute trace overhead>20%of bracketing untraced mean; record partial data, no automatic repeats or retrospective threshold relaxation. Fresh baseline014remains authoritative; this repeated-workload trace is not a replacement fresh-latency benchmark.

Mark actual input event and complete expected DOM count+two rAF completion, separately recording automation walltime and actual input value. Validate every row/ID/order. Attribute main-thread selftime/interval union to scripting,GC,style,layout,paint; do not sum nested durations or compositor/raster across threads into walltime. Keep unclassified/idle visible. CPU sample function locations support source hypotheses; no claim they precisely delimit sort or React commit.

React18production Profiler is disabled; current production Vite minifies/disables source maps. Therefore exact React render-versus-commit is unavailable under this no-source-change experiment. Report that limit, never infer commit by subtraction. A separate profiled build is only a future methodology proposal. Avoid instrumenting global sort/DOM methods in primary capture.

## Qualifying diagnosis and stopping decision

Actionable only when5000broad AND empty traces show the same plurality category accounting for at least30%main-thread busy selftime, complete rows/order pass, overhead stays within20%, and a narrow source-specific reversible hypothesis is supported. Pure core output can corroborate a search hypothesis but is not browser attribution. If any condition fails, end inconclusive with raw traces; do not optimize speculatively or spend more traces to obtain a preferred outcome. Independent reviewer audits category/nesting/mapping before root selects next opportunity.

Any subsequent product change must independently preregister and pass unchanged014fresh/warm25%gain,everyfresh/empty<=500ms,100row,geometry,font,accessibility,scroll and keyboard guards. This cycle cannot accept code or restore011remembered-content search. Long unequal diff remains a separate potentially cheaper engineering opportunity; its real baseline is not measured here. Choose it later if source/trace evidence points to that path or sidebar attribution stays uncertain.

## Evidence and resource accounting

Record revision,dist hashes,Chromium/Node versions,fixture hash,raw traces,all elapsed samples/overhead,bytes,stop reason,CPU category method and uncertainties. Tokens/cost unavailable unless coordinator supplies them. No adoption,retention,human completion or speedup inference. No accounts,telemetry,backend,newdependency or user data.

Primary documentation accessed2026-12-01: [Chrome Performance reference](https://developer.chrome.com/docs/devtools/performance/reference/) supports Bottom-up selftime; [timeline events](https://developer.chrome.com/docs/devtools/performance/timeline-reference/) distinguish scripting/GC/style/layout/paint; [React Profiler](https://react.dev/reference/react/Profiler) explains production profiling overhead and render duration versus commit timestamp. Current React docs mention newer features; PromptDeck usesReact18.2, so those tracks are not assumed.

## Observation result

**Inconclusive; stopped at the frozen overhead/drift gate.** Dedicated slot, audited production `10cc103` at `/tmp/promptdeck-028-integrated-jZwFrN/dist`. No5000browser trace was run. The100row complete order/count passed, but untraced-before24.638ms and untraced-after64.740ms bracketed a23.249ms traced broad reveal. Its ratio against the bracketing mean was−47.98%, exceeding the registered absolute20%limit. This is evidence of a confounded reference comparison, not evidence tracing makes the product faster or slower. Automatic stop correctly prevented unsupported attribution. The raw stopReason is null because no exception occurred; attributionAllowed:false and the single condition record the threshold stop.

[Pure core](../evaluations/sidebar-cost-attribution-v1/core-baseline.json) median search:100broad0.0427ms/empty0.0105ms;5000broad0.9486ms/empty0.2183ms. These are warmed Node compute observations on the fixed one-version library, not browser sorting shares or product responsiveness. The remaining render bottleneck stays unidentified.

[Trace result](../evaluations/sidebar-cost-attribution-v1/trace-results.json) records2.461seconds and140228eventJSONbytes; [raw100trace](../evaluations/sidebar-cost-attribution-v1/trace-100.json) retained without attributive conclusion. Node24.18.0. Manifest SHA256 `2f0f61be5bb9f53e54cfd443cbfceb3a88c5b7c37774466e981e4829d6c37ad9`; production options bundle `options-CGBpcbL0.js` SHA256 `43e013c100d1559c7c91809b6e477601b2cba1ea1ad1798f7ed3a97331a40361`. Executable was Playwright Chromium1228. The first recipe omitted the browser version string from its summary; raw trace metadata and executable provenance remain available. Do not claim exact browser build provenance beyond those artifacts.

Method learning: a tiny100row two-rAF reference is sensitive to scheduling/drift and can halt before the target workload. A future measurement-methodology experiment may preregister counterbalancing and a stable reference floor, with independent challenge; it must preserve this stopped run and cannot retrospectively rescue030. Root chooses whether that information is worth another cycle versus a focused unequal-diff baseline. No product change or performance improvement was accepted.
