# 012. Avoid quadratic comparison for identical versions

## Preregistered hypothesis

The version rail commonly loads a prompt with only one saved version. When its left and right content are exactly equal, the line comparison can emit the existing same rows directly. Avoiding the LCS matrix should reduce compute and give the manager a shorter time to a ready editor for long prompts.

## Baseline and challenge

The existing Node probe takes a median of approximately 126 ms for identical 3,000-line bodies. Chromium's initial editor-ready median in the synthetic one-version scenario was about 189 ms at 1,280 pixels and 145 ms at 640 pixels. Construction of the line matrix occurs even when the comparison pane is hidden. Identical rows still have to render. [Fixed baseline and probes](../evaluations/version-compare-v1/)

Do not rewrite the comparison algorithm or hide existing output. Add a fast path only when the original strings are exactly equal. It must preserve the current output for empty strings, whitespace, repeated lines and trailing newlines. Otherwise keep the existing algorithm and row semantics. The experiment does not target the general cost of different long versions.

## Acceptance criteria

- Every row and its order match the existing output for identical and distinct fixture pairs, including repeated lines, trailing newlines, blank input, CRLF and Unicode. Independently challenge equality and nearby nonidentical cases.
- The identical 3,000-line compute median falls by at least 80% in the fixed five-sample probe. The wide Chromium editor-ready median falls by at least 25% in the fixed three-sample 3,000-line run on the same machine with distinct built extensions. Record shorter sizes and narrow observations without claiming human completion times.
- The fixed manager probe renders the same diff row counts. A different revision view still shows insertion and deletion rows as before. Compare versions, search and basic authoring remain operable.
- Focused versioning tests, typecheck and integrated browser checks pass. An independent review verifies workload provenance and functional parity. Reverse the single source change if correctness or the wide latency threshold fails.

## Results and decision

**Accepted** at `78e6f2f`. Exact string equality returns one unchanged row per original line before allocating the comparison matrix. The distinct-input algorithm keeps its original shape and behavior.

| Synthetic 3,000-line scenario | Baseline median | Candidate median |
| --- | ---: | ---: |
| Fixed Node identical comparison | 125.75 ms | 0.042 ms |
| Fixed Chromium wide manager readiness | 188.72 ms | 98.96 ms |
| Independent Node comparison | 169.35 ms | 0.101 ms |
| Independent Chromium wide manager readiness | 213.25 ms | 91.54 ms |
| Independent Chromium narrow manager readiness | 177.25 ms | 58.11 ms |

The fixed row counts matched at every size and width. Independent comparison returned identical rows for **150/150** deterministic pairs, including equal, nearby distinct, repeated, blank, CRLF, Unicode and trailing-newline inputs. An additional Chromium journey exercised unequal insert/delete rows, selecting equal versions, manager search and saving a new version. All four checks passed. Typecheck, six focused versioning tests and production build also passed. [Raw timing and parity evidence](../evaluations/version-compare-v1/) · [Independent UI](../evaluations/version-compare-v1/independent-ui.json)

## Learning and boundary

Measure compute and browser readiness separately. Most of the savings in the identical case came from removing quadratic allocation. The browser still creates the same output rows, and unequal content still takes the original comparison path. These synthetic timings describe the measured machine and workload.
