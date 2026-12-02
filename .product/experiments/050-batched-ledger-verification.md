# 050. Reduce repeated Git overhead in ledger verification

Discovery is complete. The fixed comparison and workflow trial are unstarted.

## Evidence and hypothesis

Verification of the exact committed ledger at `cc6e22e` checks 552 checkpoints across 46 completed iterations. Two ordinary runs took 2.15 and 2.32 seconds. A scratch batch read plus the same content SHA-256 comparisons took 0.067 and 0.085 seconds. These measurements cover healthy committed evidence on one host. A scoped source archive saved about 65 ms in the same small sample, so archive specialization has lower priority. [Workflow cost observation](../evaluations/rsi-workflow-cost-v1/)

Recover historical evidence for `check` through a bounded Git batch read while keeping every phase, decision, revision and exact-content verification. Reduce cumulative checking time as the record grows. Keep the existing ledger format, locks, resource authorizations and mutation paths.

## Challenge

The default batch protocol includes a header and an exact-length payload. Preserve bytes for binary evidence, line endings and paths with spaces or unusual names. Check ordering, Git exit and missing objects as well as healthy hashes. Consider whether a simpler memoized read can meet the target before introducing complex parsing. Use a bounded reader if the one-process approach would otherwise accumulate every evidence blob in memory. Structure validation and individual mutation-time verification remain required.

## Criteria to freeze before implementation

1. Run the existing `check` command and the candidate against the same healthy exact committed record and disposable controlled records. Verify empty or resumable ledgers, malformed phase order or decision, invalid revision, missing Git evidence and wrong SHA-256. Preserve clear nonzero failures and required valid outcomes. Use a binary file with newline and NUL bytes and a path with spaces. Independently challenge delimiter, repeated reference and child failure handling where practical.
2. Keep every recorded digest and inspect evidence from its committed revision. A changed working-tree copy cannot substitute for historical bytes. A failed check writes no ledger or Git state. Existing `advance`, `open`, `close` and lock behavior retain the current contract.
3. Measure at least four paired wall-clock samples against the same frozen healthy ledger in a dedicated window, with alternating order and the same reality checks. Reduce median verification wall time by at least 50 percent. Report process memory where supported and keep capture bounded as the ledger grows. The first scratch measurements motivate the experiment and stay separate from acceptance. No product, UI or dependency change is involved.
