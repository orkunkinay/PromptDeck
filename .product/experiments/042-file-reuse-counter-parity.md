# 042. Count one file-backed reuse once

Status: accepted. Main source `9bc0312` matches audited candidate `a056a25` across product code and tests.

## Decision and measurement

The fixed comparison improved from **3/9 to 9/9** combinations and **83/99 to 99/99** assertions. In all 18 file-recorder copies, exact copied text arrived once. A file-backed reuse now stores the same counters as the browser, including the next reuse, the constructed below-cap searches and the capped cases. Native VS Code independently improved from **1/3 to 3/3** journeys and **44/48 to 48/48** checks. The original native targeting and verified-readiness insertion controls passed **4/4** and **5/5**. [Fixed evidence](../evaluations/file-reuse-counter-v1/), [Independent review](../evaluations/file-reuse-counter-v1/independent/independent-review.md)

The untouched 040 replay is preserved at **16/17**. Its simultaneous-publication observer let one busy process exit before the peer checked liveness. The peer then recovered that dead marker and committed safely. The registered both-live observation requires both processes to remain alive through their decision. A separately frozen observer held both at their first marker-removal decision and preserved the original case predicates. The accepted build and candidate each pass **8/8** with both live PIDs, both real markers, zero prior renames and exact records after explicit retries. The original asymmetric observation also shows no acknowledged loss. Copy during contention kept its established successful outcome. [040 paired calibration](../evaluations/file-reuse-counter-v1/README.md)

The product change derives both increments from the saved pre-update counters. It leaves historical counts as saved because their origin cannot be inferred. Both build outputs matched the evaluated CLI and native bundles byte for byte. The integrated build passed 244 unit tests and 12 Chromium smoke tests, with eight optional storage skips. These synthetic cases do not establish frequency, human ranking quality, retention, or timing gains. Exact cost and tokens were unavailable. [Build verification](../evaluations/file-reuse-counter-v1/verification.json)

## Evidence and hypothesis

Nine controlled CLI copies each completed once. The comparison ran the browser repository's usage update against native Chromium IndexedDB. When the saved `useCount` was missing or zero, one CLI copy yielded a use count one larger than the browser in six of nine cases. Existing positive counts matched. Four constructed unsaturated searches chose a different first row after the same use. At the score cap the counter discrepancy remained without changing rank. Authored fields and histories were unchanged. The fixture verifies the mechanism. It supplies no estimate of real ranking errors or usage. [Discovery](../evaluations/usage-counter-discovery-v1/)

Compute both file-backed counters from the same pre-update record. The existing browser fallback treats missing or zero use count as the previous usage count, and gives a positive saved use count priority. Keep that behavior and the current ranking weights. Existing data can reflect many previous operations, so leave already saved counters as they are and correct only subsequent updates.

## Criteria to freeze before implementation

1. For initial usage counts 0, 5 and 20 combined with absent, zero and positive use counts, one successful file-backed reuse produces the same exact counters as the browser and one completed copy. A second successful reuse increases each effective count exactly once. Preserve prompt IDs, authored text, history, settings and timestamp semantics.
2. Confirm the actual shared search restores parity with the browser in the constructed below-cap ties. Preserve exact and fuzzy behavior for queries outside the fixture, the capped cases and the fixed general search results. No change to ranking, browser persistence or migration.
3. Controlled CLI IO records the intended copy text once. Use a distinct independent fixture through real native VS Code insertion and capture the exact persisted file counters. Keep the 040 busy case intact, with successful copy and zero usage write during active contention. Original native insertion target and read-only outcome controls remain applicable.
4. Use exact tracked builds, synthetic files and profiles, no system clipboard, and paired observers with full source and artifact identity. Keep existing core/CLI/native/browser checks and package validation. Accept only after the fixed and independent criteria pass. No user-frequency, latency or retention claim follows from these results.
