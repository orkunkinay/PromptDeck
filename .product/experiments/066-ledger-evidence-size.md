# 066. Verify large committed evidence without expanding batch capture

Accepted as a bounded improvement to committed receipt verification. Product application behavior stays outside this tooling change.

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

## Results and decision

Fixed correctness improved from 4/12 cases and 105/120 checks to 12/12 and 120/120. The actual retained receipt and binary checkpoints through 4 MiB now verify directly. The historical checker still uses the original committed bytes when the working copy changes. The previous verifier's 18 fixed, 11 independent and two split-group regression cases pass on the candidate.

The independent raw candidate scored 8/9. Its timeout stopped the subprocess after 5.139 seconds of observed end-to-end time, closed the child and preserved the exact ledger and lock lifecycle. The first predicate recognized the words timeout and deadline but missed the duration announcement. The paired static audit accepts that explicit duration while retaining the process and state requirements. It scores 1/9 on the baseline and 9/9 with 50/50 checks on the candidate. A separate child returned the complete 2,097,169-byte output and exited 7. The checker rejected it. The over-limit child also rejected with an actionable diagnostic and closed. No child, temporary repository or native application remained open after the trials.

Six dedicated matched pairs on the unchanged healthy ledger measured median wall time from 254.4 to 261.1 ms and median peak RSS from 73.49 to 73.09 MB. Both meet the fixed cost gates. The first 683.2 ms baseline sample remains in the evidence, and the measurements support ordinary cost compatibility on this host. The exact tested script is integrated as `48f24ce` and verifies the live committed ledger.

Retain the compact receipt option for larger raw artifacts. Its direct digest covers the receipt's own bytes, and the referenced raw file remains separately verifiable. The new path caps single-file evidence at 4 MiB, keeps the existing 1 MiB batch capture, uses 64 KiB working-file hashing chunks and bounds scalar fallback time. Platform fault and resource measurements reflect the tested host.

[Integrated results](../evaluations/ledger-large-evidence-v1/candidate-verification.json) · [Independent review](../evaluations/ledger-large-evidence-v1/independent/independent-review.md) · [Paired cost receipts](../evaluations/ledger-large-evidence-v1/performance/paired.json)
