# 021. Reject ambiguous records within one backup

The recorded baseline preceded the shared validator experiment.

## Problem and hypothesis

017 protects local command owners but does not add incoming records to its local ownership map. A single backup can therefore contain two owners of a normalized command/alias or two records with the same ID. Synthetic CLI and Chromium probes observed successful imports followed by ambiguous execution and silent record loss. Real-user frequency is unknown. Prior buggy versions could generate such snapshots, so invalidating a backup must not imply deleting it or the user's existing library.

A shared validation check can reject cross-record ID or token ambiguity before planning or writing. Preserve unambiguous historical backups and keep recovery of rejected files a separate choice.

## Frozen baseline

[Corpus and reproduction](../evaluations/backup-incoming-ownership-v1/README.md). Nine cases × three CLI modes; two cases × three actual browser modes. Fixed revision `b6def09b8cbb786094aa132c01328c63a65d8cca`. All 27 CLI imports and six browser imports currently succeed. All previews preserve data. Merge duplicate IDs report two added but store only one; browser Replace also stores only the second. All three cross-record token overlap cases remain accepted. CLI Replace's retention of duplicate IDs does not provide browser portability.

## Predeclared success and guards

- Reject primary/primary, primary/alias, case-normalized alias/alias and duplicate-ID cross-record cases before mutation for merge-safe, merge-update and Replace. Reject even identical duplicate IDs: implicit deduplication changes record count and conceals damage. Reject the ambiguous legacy schema-0 control after migration too.
- Error diagnostics identify the duplicate ID or normalized address and both one-based record positions (titles/IDs may supplement). Distinguish an invalid incoming backup from ordinary conflicts against the current library. Include useful guidance to preserve the original file and resolve ambiguity in a separate copy; do not imply automatic recovery exists.
- CLI preview and apply must both fail with nonzero exit and actionable diagnostics; existing library bytes must remain EXACTLY equal after each rejected operation. Error must occur before settings change, safety snapshot replacement or prompt writes. Preserve original backup bytes too.
- Browser upload must expose the same actionable validation failure and offer no applicable destructive import. Existing records/settings remain equal after error and reload. Positive upload/apply controls verify the observer is live. Native VS Code uses shared core validation; report host validation separately if unavailable.
- Unique library and repeated command aliases within ONE record remain valid in all modes. Deduplicate the token set only while checking ownership and preserve the original aliases. Normalize addresses using existing command/alias ownership semantics; do not invent trimming or new resolver precedence. The valid schema-0 control migrates and imports successfully.
- Counts for accepted controls match persisted records: merge modes retain sentinel plus both unique records, Replace contains only incoming records. Preserve 017 local ownership, 019 placeholder/default/history behavior, stale-write guards and untouched fixed v1. Run targeted backup/core tests and independently review same-record and case/slash-normalization holdouts.

Required result is 100% of the rejection/positive-control matrix, no hidden mutation and independent review. Use timings as diagnostics and keep validation within the existing dependencies. Use the cheap whole-backup linear validation pass with in-memory identity/token maps if adequate.

## Recovery policy and decision

Rejecting a damaged legacy snapshot blocks immediate import, but retains the only original source of recoverable records and prevents the current library being overwritten. A separate explicit recovery workflow could rename commands or assign fresh identities after the user reviews every affected record. That workflow needs its own evidence and authorization; it must not be smuggled into this experiment. A clear error alone may leave nontechnical recovery difficult; record this limitation honestly.

Accept only if the frozen matrix, independent holdouts and required regression tests pass. Reject/revise on silent repairs, disabling all old-schema imports, false positives within one record, incomplete diagnostics or mutation before rejection. Revert scoped product changes on failure; retain baseline and failed evidence. Mechanism confidence and impact are high for affected files. User frequency remains unverified.

## Results and decision

**Accepted** at `247b39b` and `23b7720`. Validation checks each backup record once after schema migration. It rejects repeated IDs and normalized command or alias ownership across records before an import plan is created. The error names the record positions and conflicting value and explains how to preserve the original file. A follow-up escapes control characters in quoted diagnostics.

The fixed CLI improved from **9/27 to 27/27**. The actual Chromium matrix improved from **3/9 to 9/9**, including three applied valid controls. Each rejected browser upload stopped before choosing a mode and preserved prompts, settings and the prior safety snapshot. Independent tests improved from **6/21 to 21/21** on the packaged CLI. Three actual browser holdouts and three diagnostic controls also passed. Rejected CLI attempts preserved byte-identical original backups and current libraries. [Evaluation artifacts](../evaluations/backup-incoming-ownership-v1/)

Prior independent ownership and placeholder checks passed **44/44** and **10/10**. The final archive passed 211 unit tests, 12 Chromium smoke tests, typecheck, CLI and browser builds, package validation and unchanged frozen v1 scores. Four optional IndexedDB tests were skipped. Native VS Code uses the shared validator and awaits a dedicated invalid-backup host scenario.

## Learning and boundary

An import result can claim that every input was added while a keyed store has already discarded one record. Compare reported counts with persisted IDs and subsequent command resolution. A validation failure should preserve the current data, its prior safety snapshot and the only source backup. Invalid legacy snapshots now require an explicitly repaired copy before import. Guided recovery remains a separate product opportunity.
