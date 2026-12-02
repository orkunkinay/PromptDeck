# Large committed ledger evidence discovery

Synthetic reproduction of the RSI checker's committed-evidence size boundary. No product or main ledger was modified. Run from repository root:

```sh
node .product/evaluations/ledger-large-evidence-discovery-v1/run.mjs
```

The runner reads the exact checker and retained large evidence from `dded7530ae9073daa590b3e37a0bee1ced882473`, then creates an owned temporary Git repository using the existing configured Git identity through command-local options. It seeds committed evidence, runs actual `advance remember` and `check`, and removes the entire disposable repository in finally. No user UI, editor, clipboard, profile or network is used. The actual raw fixture remains in its original committed location; it is not duplicated here.

[First results](first-results.json) reproduce the boundary on Node24.18.0:

| Committed evidence bytes | Advance | Historical check | Default scalar cat-file capture |
| --- | --- | --- | --- |
| 1,024 | Pass | Pass | Exact bytes |
| 1,048,576 | Pass | Pass | Exact bytes |
| 1,048,577 | Fail | Fail | ENOBUFS |
| 1,440,698, original retained JSON | Fail | Fail | ENOBUFS |

Large failures say Cannot recover evidence even though Git objects and working bytes exist. The original raw SHA-256 is `7c16f26683934466b4a53c43dd1ebbb25853d0a0fdfe8ddd595cf91694667b56`. It is read successfully with a discovery-only bounded4MiB capture. All failed advances leave state byte-identical, every check leaves state unchanged, and no lock remains. This is a workflow limitation, not observed evidence corruption or data loss.

## Root cause and existing constraints

In scripts/product-rsi.mjs, evidenceAt executes Git cat-file with no maxBuffer override, inheriting the1MiB Node child-output limit. advance uses this scalar path. verifyEvidence uses32-entry groups and an explicit1MiB batch capture; on ENOBUFS it recursively splits, then sends a singleton to evidenceAt. The same limit therefore remains for any individually oversized blob. Batch headers alone can overflow for a boundary-size blob, but scalar fallback succeeds at exactly1MiB in this trial.

Experiment050 intentionally bounded each captured response at1MiB, retained exact binary hashes and historical revisions, and verified an oversized aggregate group split. That holdout exercised multiple smaller blobs, not a single oversized object. Its healthy552-checkpoint median speedup92.36% and measured65.8→71.8MB peak memory belong to that frozen workload; this discovery does not invalidate or reproduce those measurements. Preserve lock ownership, phase/session budgets, committed-revision checks, byte-exact hashing, special-path behavior and read-only failure guarantees. Do not silently make capture unbounded or reclassify this ENOBUFS as missing evidence.

## Options and falsifiable next-cycle criteria

A compact manifest is a useful immediate evidence organization choice, provided the manifest pins exact raw hashes and the raw artifact remains committed and independently verified. Merely ledger-checking that manifest does not recursively verify its linked raw files; do not claim the original raw is covered by the ledger's digest check. This avoids checker work but leaves a general single-blob size limit and extra manual verification burden.

A bounded scalar fallback is the smaller root-cause candidate: retain the fast1MiB grouped path and recover an oversized singleton through a separately bounded route, preserving byte-exact digest checks. Possible implementations include explicit finite size-aware capture, or an owned temporary-file/streaming hash path with finite byte/time/disk limits and cleanup. Raising the capture ceiling alone moves the failure boundary and allocates proportionally; a streaming path adds lifecycle/error complexity. Choose a documented support limit and resource policy before implementation, rather than making output unlimited. No implementation or resource-limit increase is authorized by this discovery itself.

Freeze a separate experiment before changing the checker:

- Same committed exact1,440,698B fixture and synthetic1MiB−1/1MiB/1MiB+1 binary evidence must pass both actual advance and historical check under the declared support cap; successful advance records the original revision and SHA.
- Wrong digest, missing object, changed uncommitted copy, malformed batch/child failure, binary newline/NUL, repeated references and unusual paths retain fail-closed behavior. Failed operations preserve ledger/Git bytes and remove only their own lock/temp resources.
- Explicit over-support-cap and timeout/child-fault cases fail nonzero with an actionable bounded-resource reason; no unbounded buffer or hidden retry. Normal small blobs retain the batch fast path. Cover oversized singleton fallback and grouped mixed-small/large cases independently.
- Reuse the frozen050 integrity suite. Measure healthy-ledger checking and memory in alternating dedicated samples against an exact accepted comparator, declaring the acceptable cost before running. Report single-large-blob resource use separately; source correctness alone cannot establish bounded memory or latency.
- Preserve these first raw observations and the original050 results. Accept a checker change only after an independent holdout; a clear compact-manifest limitation or decision to defer can be a valid outcome.
