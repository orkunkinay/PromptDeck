# Usage-counter parity discovery

On exact accepted source `ede7a6d22abbb1220a38dbb24f7adfe35254ce25`, one successful CLI copy can store a `useCount` one higher than the browser repository stores for the same starting prompt. Nine synthetic counter combinations were exercised through the tracked CLI `run` with an explicit file recorder replacing only the copy IO boundary. Each recorded exactly one copy of the expected body and status 0. The browser comparison executed the real repository method in native Chromium IndexedDB, with its notification storage endpoint stubbed. [Results and hashes](discovery.json)

| Starting usageCount | Starting useCount | File after copy | Browser after usage | Search first-row difference |
| ---: | --- | --- | --- | --- |
| 0 | absent | usage 1, use 2 | usage 1, use 1 | Yes |
| 0 | 0 | usage 1, use 2 | usage 1, use 1 | Yes |
| 0 | 2 | usage 1, use 3 | usage 1, use 3 | No |
| 5 | absent | usage 6, use 7 | usage 6, use 6 | Yes |
| 5 | 0 | usage 6, use 7 | usage 6, use 6 | Yes |
| 5 | 2 | usage 6, use 3 | usage 6, use 3 | No |
| 20 | absent | usage 21, use 22 | usage 21, use 21 | No, boost capped |
| 20 | 0 | usage 21, use 22 | usage 21, use 21 | No, boost capped |
| 20 | 2 | usage 21, use 3 | usage 21, use 3 | No |

The tracked file method mutates `usageCount` first, then uses that already-incremented property as a fallback while calculating `useCount`. The browser method computes both properties from the old prompt. Existing positive `useCount` bypasses the fallback and therefore matches in all three positive controls. The file method in the 040 concurrency candidate retains the same arithmetic. Authored prompt fields, body and versions remain exact in every observation. No repair or migration is attempted here.

The shared search uses `useCount ?? usageCount` for its usage boost. Each fixture included a companion prompt with the same title-prefix relevance and recency, and a counter equal to the browser's expected next count. In four cases the file target's extra point contributed three extra score units and moved it ahead of the companion. For the zero/absent initial fixture, the file target scored 430 versus 427, while the browser produced a 427 tie resolved in favor of `Shared companion` over `Shared target`. At a starting usage count of 20 the capped boost hid the counter discrepancy. The queries were actual shared search calls against the saved file and stored browser results. They are constructed counterexamples, not estimates of ranking impact or user frequency.

```sh
node .product/evaluations/usage-counter-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/usage-discovery.json
```

The runner uses existing esbuild to compile the selected archive's real CLI/core and browser repository source. The Node copy override writes one exact string array to a temporary recorder file. The operating-system clipboard is never called. The Chromium page has an isolated synthetic origin and database, and the database/browser and all temporary files are deleted in `finally`. Hashes identify source, driver, fixture and observer. The complete raw is gzip-compressed in `discovery.raw.json.gz`, with encoded/decoded hashes in the summary, to retain exact rows and timestamps without duplicating them throughout product memory.

An initial exploratory pass used an in-memory copy recorder and found the same nine/six/four outcomes. Its complete result is retained as `initial-memory-recorder.raw.json.gz`. The next pass added a file recorder to the same IO override and reproduced all outcomes. There was no product change or repaired expected result. Native VS Code insertion, OS clipboard integration, repeated-copy frequency, human ranking quality and a correction for previously inflated stored counts remain unmeasured. A future narrow fix should calculate both next counts from the same old snapshot and retain the established legacy fallback for absent or zero `useCount` unless separately justified.
