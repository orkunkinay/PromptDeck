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
