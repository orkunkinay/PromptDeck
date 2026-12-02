# 066. Verify large committed evidence without expanding batch capture

Active process experiment. Both correctness observers recorded the accepted checker before candidate testing. The separate locked-editor opportunity is ready for its browser comparator after this bounded trial.

## Evidence and hypothesis

An actual 1,440,698-byte browser receipt was committed and readable by Git. The ledger reported that it could not recover it. The independent reproduction succeeded through 1 MiB and failed at 1 MiB plus one byte in both checkpoint recording and historical verification. Git's bytes and the ledger's state stayed intact. The exact raw evidence remains committed, and a compact receipt allowed the session to proceed. That receipt's digest does not automatically cover its linked raw data. [Size-boundary discovery](../evaluations/ledger-large-evidence-discovery-v1/)

A bounded digest path for large single blobs could retain a direct record of exact committed evidence. It should preserve the small-evidence batch speed and memory bounds established in iteration 050. Keep the existing 32-entry and 1 MiB batch limits. Compare an individual stream hash up to 4 MiB, with a five-second deadline per fallback. The 4 MiB support boundary gives the observed 1.44 MB receipt room to grow within a finite budget. [Prior bounded verifier](050-batched-ledger-verification.md)

## Challenge and criteria

1. Use the exact retained receipt and synthetic binary evidence at 1 MiB minus one byte, 1 MiB, 1 MiB plus one byte, and the declared support limit. Actual advance must record the original revision and exact SHA-256. Historical check must verify the original bytes after uncommitted file changes. Test a large singleton and a group mixing it with small evidence.
2. Preserve the frozen integrity suites and lock ownership. Wrong hashes, absent blobs, nonzero Git exits, malformed batch output, timeout and evidence above the support boundary still fail. Give an actionable reason for a resource-limit rejection. Failed advances preserve ledger bytes and remove their owned lock and scratch state. Read-only checks preserve ledger and Git state. Compare unusual and binary paths using the existing fixtures.
3. Use at least six alternating matched pairs on the exact healthy ledger closed at `a4cbc30`. Median wall time must stay within the baseline plus the larger of 20% or 35 ms. Median peak resident memory must stay within the baseline plus 8 MiB. Report the large-evidence path separately. No unbounded process output, new product dependency or product change.
4. Keep the compact committed receipt workflow available. Compare the tested change against that lower-complexity workaround. If direct verification misses the integrity or cost criteria, retain the workaround and report the observed boundary with the original evidence.

## Frozen before-state

The preserved first fixed run scored 5/12. Its size-message predicate matched a filename substring in the generic recovery error. The paired correction excludes that filename and applies the same predeclared diagnostic criterion. The corrected result is 4/12 and 105/120. Small, missing-object and existing-lock controls pass. Valid receipts above 1 MiB fail before verification and over-limit recovery gives no actionable cause.

The independent first raw score was 3/9. A separate stronger audit excludes the filename from the resource diagnosis and requires actual checksum comparison of the second repeated reference. It records 1/9 supported outcomes. The original checker could reject before that checksum or the injected nonzero-after-output boundary. An intentional child stall hit the observer cutoff, and the private fixture recorded and cleaned its leftover lock. [Fixed before-state](../evaluations/ledger-large-evidence-v1/fixed/) · [Independent before-state](../evaluations/ledger-large-evidence-v1/independent/)
