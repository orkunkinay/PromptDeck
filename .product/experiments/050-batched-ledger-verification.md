# 050. Reduce repeated Git overhead in ledger verification

Accepted. The tested checker is integrated in `48ddb7c2b1d6fe74f508b6539dff2ad2a10003ed`.

## Evidence and hypothesis

Verification of the exact committed ledger at `cc6e22e` checks 552 checkpoints across 46 completed iterations. Two ordinary runs took 2.15 and 2.32 seconds. A scratch batch read plus the same content SHA-256 comparisons took 0.067 and 0.085 seconds. These measurements cover healthy committed evidence on one host. A scoped source archive saved about 65 ms in the same small sample, so archive specialization has lower priority. [Workflow cost observation](../evaluations/rsi-workflow-cost-v1/)

Recover historical evidence for `check` through a bounded Git batch read while keeping every phase, decision, revision and exact-content verification. Reduce cumulative checking time as the record grows. Keep the existing ledger format, locks, resource authorizations and mutation paths.

## Challenge

The default batch protocol includes a header and an exact-length payload. Preserve bytes for binary evidence, line endings and paths with spaces or unusual names. Check ordering, Git exit and missing objects as well as healthy hashes. Consider whether a simpler memoized read can meet the target before introducing complex parsing. Use a bounded reader if the one-process approach would otherwise accumulate every evidence blob in memory. Structure validation and individual mutation-time verification remain required.

## Criteria to freeze before implementation

1. Run the existing `check` command and the candidate against the same healthy exact committed record and disposable controlled records. Verify empty or resumable ledgers, malformed phase order or decision, invalid revision, missing Git evidence and wrong SHA-256. Preserve clear nonzero failures and required valid outcomes. Use a binary file with newline and NUL bytes and a path with spaces. Independently challenge delimiter, repeated reference and child failure handling where practical.
2. Keep every recorded digest and inspect evidence from its committed revision. A changed working-tree copy cannot substitute for historical bytes. A failed check writes no ledger or Git state. Existing `advance`, `open`, `close` and lock behavior retain the current contract.
3. Measure at least four paired wall-clock samples against the same frozen healthy ledger in a dedicated window, with alternating order and the same reality checks. Reduce median verification wall time by at least 50 percent. Report process memory where supported and keep capture bounded as the ledger grows. The first scratch measurements motivate the experiment and stay separate from acceptance. No product, UI or dependency change is involved.

## Decision and learning

All **18/18** fixed and **11/11** independent cases pass on both checkers. The cases cover committed history and working-tree drift, binary evidence, repeated references, invalid structure, missing Git objects and child failure or malformed output. A separate oversized-group holdout observed a real 1.31 MB Git response split into two smaller groups. The healthy record passed and a wrong final digest still failed. Existing mutation-time scalar verification remains in place. [Fixed results](../evaluations/rsi-verification-v1/results.md) [Independent review](../evaluations/ledger-batch-verification-v1/independent/independent-review.md)

Four alternating matched pairs on the frozen 552-checkpoint ledger reduced median wall time from **2.892 to 0.221 seconds**, a **92.36%** reduction. Median peak resident memory increased from **65.8 to 71.8 MB** on the measured host. Each subprocess capture is capped at 1 MiB, and oversized groups split within a fixed 32-entry maximum. Special paths retain the original individual recovery. Native product behavior and the ledger format are unchanged. [Measured performance and hashes](../evaluations/rsi-verification-v1/verification.json)

The integrated checker also verified the current live ledger. The first reported failure can differ when a single ledger has multiple structural and evidence errors, because structural validation completes before batch recovery. Both classes still fail closed. The small observed archive stream savings did not justify introducing a separate archive workflow. [Initial workflow observation](../evaluations/rsi-workflow-cost-v1/observation.json)
