# 011. Retrieve a remembered phrase from the browser manager

## Preregistered hypothesis

A browser manager can recover prompts from a remembered literal phrase while preserving metadata retrieval, current-version meaning and local responsiveness. Append matching effective-default content rows after the existing metadata results. A successful synthetic experiment establishes capability and bounded cost. The frequency and value of forgotten-title retrieval for PromptDeck users remain unverified.

## Evidence and challenge

Raycast documents snippet search by name, keyword and content. Espanso #1121 describes an individual's difficulty recalling long trigger names, with partial-letter trigger search requested as a solution. Stuff I've Seen studied re-finding previously encountered information and found contextual cues useful. These sources support examining recall workflows. They do not establish PromptDeck demand or a preferred ranking rule. [Raycast](https://manual.raycast.com/snippets) · [Espanso feedback](https://github.com/espanso/espanso/issues/1121) · [SIGIR research](https://www.microsoft.com/en-us/research/publication/stuff-ive-seen-a-system-for-personal-information-retrieval-and-re-use/)

The existing v1 suite preserves a failed single-word body-memory case. The new fixed development fixture uses literal multiword phrases. In the actual rendered manager, eight content-retrieval cases failed and nine metadata/negative cases passed. A separate component check showed the palette grammar rejects multiword text after its trigger. Shared search also feeds CLI fuzzy resolution, where adding body matches would change read/copy addressing. Keep this first experiment within the browser manager. [Fixed suite](../evaluations/remembered-content-v1/)

## Scope and criteria

- Preserve the metadata result IDs, scores, reasons and order for every existing query. Append each additional content match once, with a reason identifying content. The fixed mixed case keeps its metadata title match first.
- Match a contiguous literal phrase after case folding, trimming and whitespace collapse. Require at least two nonempty tokens. A leading slash retains existing command intent. Single-word and empty queries retain their current behavior.
- Read only the effective default version through the existing version helper. Fall back to the first version for a missing default ID. Exclude stale body text, historical versions and variant-only text.
- All eighteen fixture-oracle assertions and seventeen rendered-manager development cases must pass. Duplicate content checks the complete relevant set, not a fabricated unique intended answer. Guaranteed misses and separated terms must return no added content rows.
- Freeze a separate independent reviewer corpus before candidate inspection under the recorded reviewer protocol. Its remembered phrases and negative/version/cache-invalidation checks must pass. Keep that corpus and the development corpus distinct.
- The unchanged v1 suite keeps its current 9/10 search, 4/4 CLI and 6/6 browser results. The original single-word body-memory gap remains recorded. Shared CLI and palette resolution do not gain content matching as a side effect.
- At each fixed size, warm manager p95 must stay within 50 ms of its recorded baseline and below 100 ms. The first measured recalled-phrase query must complete within 250 ms. A common phrase matching thousands of prompts must settle within 500 ms. These are engineering guardrails for this experiment, pending human evidence about acceptable latency.
- Measure any one-time normalized-content preparation separately and keep it below 250 ms at the fixed 5,000-record fixture. Keep sustained retained heap growth attributable to a cache below twice the fixture's UTF-16 content size. Garbage-collected heap deltas are noisy, so investigate a failing observation rather than hiding it with one favorable run.
- No account, network lookup, telemetry, embedding service or dependency is required. Typecheck, relevant technical tests and independent interface review precede acceptance.

## Cost baseline and rejection

The registered fixture has about 24.3 million default characters at 5,000 prompts. In the recorded baseline, metadata search p95 was about 1.5–1.8 ms, and an uncached normalization-plus-substring reference scan was about 75–87 ms per query. Rendered metadata search p95 was about 39 ms at 5,000 prompts and about 25 ms at the smaller sizes, including automation. Raw samples are retained in baseline.json. The reference scan's cost is sufficient reason to reject an unbounded implementation even if retrieval cases pass.

Reject or revise if any metadata order changes, a historical/variant/stale body becomes eligible, false matches appear, shared resolution changes, the independent holdout fails or the registered latency guard fails. If cache complexity exceeds a small scoped implementation, retain the knowledge and defer the feature. An alternative could improve descriptions or capture instead. There is no requirement to ship a feature.

## Validation and rollback

Use the original frozen source archive and a separate candidate build with identical fixture hashes. Report correctness and latency separately. Use normal manager typing and content selection, then validate the intended saved text. Observe CPU and heap in the component process with their scope stated. Revert the manager experiment independently if it fails. Native assistive technology, human completion time, adoption and satisfaction require separate evidence.

## Results and decision

**Revise and defer.** The candidate `5b1f284` passed retrieval correctness and exceeded the registered common-query responsiveness limit in an independent fresh workload. Its scoped source and regression tests were reverted in a new commit. Keep the benchmark, source comparison and all observations to guide a separate sidebar rendering experiment.

| Synthetic check | Baseline | Candidate |
| --- | ---: | ---: |
| Rendered development manager cases | 9/17 | 17/17 |
| Component fixture and metadata-parity checks | 18/18 fixture oracle | 18/18 actual helper |
| Independent correctness, boundaries and mutation checks | Held-out review | 47/47 |
| 5,000-prompt warm manager p95 | 39.357 ms | 40.422 ms |
| First measured recalled phrase | No content result | 45.863 ms |
| Fixed warmed 4,988-result common phrase | No content result | 482.558 ms |
| Independent fixed warmed common phrase | No content result | 483.500 ms |
| Independent fresh common phrase at 1,280 × 900 | No content result | 699.045 / 461.315 / 494.691 ms |

The 699 ms fresh trial fails the preregistered 500 ms cap at the registered viewport. Additional trials at 720 pixels high were 625.719, 592.432 and 600.338 ms. Each returned all 4,988 expected rows. Correct result count does not satisfy the latency guard. The candidate's actual helper cost was about 5.6–6.9 ms p95 at 5,000 prompts, without a cache or one-time preparation. The remaining bottleneck is consistent with rendering a large result list. These synthetic measurements cannot establish user demand or satisfaction. [Development results](../evaluations/remembered-content-v1/candidate.json) · [Component costs](../evaluations/remembered-content-v1/candidate-component.json) · [Independent correctness](../evaluations/remembered-content-v1/independent.json) · [All cost observations](../evaluations/remembered-content-v1/cost-review.json)

The candidate passed typecheck, build, package policy, 174 tracked unit tests and 12 Chromium smoke tests. Four optional IndexedDB tests skipped. The shared search implementation was unchanged, and the independent corpus verified CLI and palette boundaries. The original v1 body-memory gap stays recorded. The reverted product has no content-search additions.

## Evaluation learning

An initial concern inferred from assigning an HTML input's value was disproven through Chromium. Direct value assignment strips a newline and joins tokens. Playwright fill inserts it as a space. The frozen query therefore reached the manager as a valid phrase and passed without special handling. Keep the actual input observation alongside the original case. [Input observation](../evaluations/remembered-content-v1/input-normalization.json)

The warmed full runner put the common query just below its limit. An independent fresh workload crossed it. Future large-list experiments need both workload states, with correct row sets and rendering time asserted separately. The independent raw sample field named passed checks row count only. Its latency interpretation is recorded explicitly in cost-review.json.

A future cycle may measure whether a small sidebar rendering change improves current large-library browsing before reintroducing phrase retrieval. Preserve these failed cost observations and the same guard if the feature is reconsidered.
