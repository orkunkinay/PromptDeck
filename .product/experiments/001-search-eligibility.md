# 001. Require text relevance for nonempty search

## Preregistered hypothesis

If a nonempty normalised query requires at least one existing text match before applying preference boosts, unrelated prompts cannot appear or silently resolve in CLI read paths. Ranking and scores among existing text matches stay identical. Empty and slash-only browsing keep their existing ranking.

## Baseline and challenge

On `806d83d`, build with `npm run build:cli`. In an isolated file library, add `/rsi-eval` with body `Review {{subject}}` and mark it favorite in the fixture. `search qqzx-rsi-404 --json` returned that favorite with score 80 and reason `fuzzy`. `print /qqzx-rsi-404` emitted `Review {{subject}}` with exit 0. A clean library did not return the false match. This is synthetic.

Independent pre-review confirmed that real usage updates boost metadata. It identified a separate keyboard limitation that a higher rate of honest misses could expose. The browser palette already consumes submission/navigation keys when it has no results. Investigate that separately with real keyboard events. VS Code native Quick Pick is outside this search change.

## Acceptance criteria

- A guaranteed textual miss returns no rows with each boost source, including legacy usage count, recency, host use and host preference. CLI `print` returns exit 2 and writes no prompt body for that miss.
- Browser manager and palette surface their existing empty states for guaranteed misses even with boosted prompts. No unrelated prompt is inserted.
- Eligible result IDs, scores, reasons and sort order equal the baseline filtered to text matches on an independent differential corpus. Empty and slash-only queries match baseline exactly. Preserve exact, prefix, fuzzy and tag hits.
- Existing typecheck, focused regressions and extension smoke tests pass. Keep matching and empty-query work bounded by the existing scan, with no extra pass over the library.
- Separate independent review must agree that the eligibility change meets the criteria. Any residual no-result keyboard limitation is recorded.

## Results and decision

**Accepted.** Implementation `c68f543` exits before preference boosts when a normalised query has a base score of zero. It adds no search pass, input or dependency. For eligible prompts, the existing boost and sort code still runs.

| Synthetic outcome | Before | After |
| --- | ---: | ---: |
| Fixed core search scenarios | 6/10 | 9/10 |
| Packaged CLI scenarios | 3/4 | 4/4 |
| Built Chromium extension scenarios | 5/6 | 6/6 |
| Unrelated prompt returned by CLI print with one used prompt | Exit 0, wrong body | Exit 2, empty stdout |
| Unrelated prompt inserted by Enter with previously used seeds | Wrong body inserted | No matching prompt, typed trigger intact |
| 5,000-prompt search median / p95 | 2.236 / 2.836 ms | 2.022 / 2.371 ms |

Raw outputs are in [baseline](../evaluations/v1/baseline.json) and [candidate](../evaluations/v1/search-eligibility.json). The only remaining search holdout failure is remembered body content. A single automated run, including manager first-result timing of 83.77 → 85.53 ms at 5,000 prompts, supports no speed claim.

Independent review exercised six isolated boost sources. All six false positives disappeared. Across 100 synthetic prompts, 15 queries and two host contexts, all 30 comparisons preserved eligible IDs, scores, reasons and ordering against the original implementation with text-ineligible rows removed. Empty, whitespace and slash-only queries were covered. An independent packaged CLI probe checked exit code and payload, and an isolated Chromium palette probe verified that real Enter no longer inserts the unrelated used prompt. Normal aliases still inserted. Chromium manager misses showed zero sidebar rows while the active editor stayed open. VS Code's webview consumes shared search, with visual validation still pending.

Typecheck, unit suite, package validation and all 12 existing browser smoke tests passed. Four pre-existing IndexedDB tests were skipped because the optional harness is not installed. No user library or system clipboard was used in the experiment.

## Learning and next step

Check the terminal output boundary as well as the search result count. An incorrect zero-precondition fallback can turn a text lookup into a successful pipeline operation. In Chromium, the palette still consumes Enter and Tab on an empty result. Test host keyboard recovery as a follow-up.

An independent suite review found that a result with both expected count and expected first item could pass on count alone. During initial v1 development the pass predicate was corrected to require both, before base and candidate artifacts were frozen. The review also added a boosted-library CLI miss. Later suite changes need their own versioned evidence and should preserve these cases. The next iteration prioritises observed editor draft loss ahead of empty-palette keys.
