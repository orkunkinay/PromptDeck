# 042. Count one file-backed reuse once

Status: prepared. The fixed baseline and product trial are unstarted.

## Evidence and hypothesis

Nine controlled CLI copies each completed once. The comparison ran the browser repository's usage update against native Chromium IndexedDB. When the saved `useCount` was missing or zero, one CLI copy yielded a use count one larger than the browser in six of nine cases. Existing positive counts matched. Four constructed unsaturated searches chose a different first row after the same use. At the score cap the counter discrepancy remained without changing rank. Authored fields and histories were unchanged. The fixture verifies the mechanism. It supplies no estimate of real ranking errors or usage. [Discovery](../evaluations/usage-counter-discovery-v1/)

Compute both file-backed counters from the same pre-update record. The existing browser fallback treats missing or zero use count as the previous usage count, and gives a positive saved use count priority. Keep that behavior and the current ranking weights. Existing data can reflect many previous operations, so leave already saved counters as they are and correct only subsequent updates.

## Criteria to freeze before implementation

1. For initial usage counts 0, 5 and 20 combined with absent, zero and positive use counts, one successful file-backed reuse produces the same exact counters as the browser and one completed copy. A second successful reuse increases each effective count exactly once. Preserve prompt IDs, authored text, history, settings and timestamp semantics.
2. Confirm the actual shared search restores parity with the browser in the constructed below-cap ties. Preserve exact and fuzzy behavior for queries outside the fixture, the capped cases and the fixed general search results. No change to ranking, browser persistence or migration.
3. Controlled CLI IO records the intended copy text once. Use a distinct independent fixture through real native VS Code insertion and capture the exact persisted file counters. Keep the 040 busy case intact, with successful copy and zero usage write during active contention. Original native insertion target and read-only outcome controls remain applicable.
4. Use exact tracked builds, synthetic files and profiles, no system clipboard, and paired observers with full source and artifact identity. Keep existing core/CLI/native/browser checks and package validation. Accept only after the fixed and independent criteria pass. No user-frequency, latency or retention claim follows from these results.
