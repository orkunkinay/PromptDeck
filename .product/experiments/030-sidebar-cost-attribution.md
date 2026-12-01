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
