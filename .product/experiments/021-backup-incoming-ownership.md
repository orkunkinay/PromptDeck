# 021 — Reject ambiguous records within one backup

Status: preregistered; baseline only, no production change.

## Problem and hypothesis

017 protects local command owners but does not add incoming records to its local ownership map. A single backup can therefore contain two owners of a normalized command/alias or two records with the same ID. Synthetic actual CLI and browser measurements show successful imports with ambiguous execution and silent record loss; this is a data-preservation issue, not a request for more lookup features. Real-user frequency is unknown. Prior buggy versions could generate such snapshots, so invalidating a backup must not imply deleting it or the user's existing library.

Hypothesis: a small shared validation preflight rejecting cross-record ID/token ambiguity before planning or any mode writes prevents this loss while preserving all unambiguous historical backups. A recovery choice is outside scope; silently picking, renaming, merging, skipping or deduplicating records is not an acceptable implementation.

## Frozen baseline

[Corpus and reproduction](../evaluations/backup-incoming-ownership-v1/README.md). Nine cases × three CLI modes; two cases × three actual browser modes. Fixed revision `b6def09b8cbb786094aa132c01328c63a65d8cca`. All 27 CLI imports and six browser imports currently succeed. All previews preserve data. Merge duplicate IDs report two added but store only one; browser Replace also stores only the second. All three cross-record token overlap cases remain accepted. CLI Replace's retention of duplicate IDs does not provide browser portability.

## Predeclared success and guards

- Reject primary/primary, primary/alias, case-normalized alias/alias and duplicate-ID cross-record cases before mutation for merge-safe, merge-update and Replace. Reject even identical duplicate IDs: implicit deduplication changes record count and conceals damage. Reject the ambiguous legacy schema-0 control after migration too.
- Error diagnostics identify the duplicate ID or normalized address and both one-based record positions (titles/IDs may supplement). Distinguish an invalid incoming backup from ordinary conflicts against the current library. Include useful guidance to preserve the original file and resolve ambiguity in a separate copy; do not imply automatic recovery exists.
- CLI preview and apply must both fail with nonzero exit and actionable diagnostics; existing library bytes must remain EXACTLY equal after each rejected operation. Error must occur before settings change, safety snapshot replacement or prompt writes. Preserve original backup bytes too.
- Browser upload must expose the same actionable validation failure and offer no applicable destructive import. Existing records/settings remain equal after error and reload. Positive upload/apply controls verify the observer is live. Native VS Code uses shared core validation; report host validation separately if unavailable.
- Unique library and repeated command aliases within ONE record remain valid in all modes. Deduplicate a record's token set for detection, not the persisted backup. Normalize addresses using existing command/alias ownership semantics; do not invent trimming or new resolver precedence. The valid schema-0 control migrates and imports successfully.
- Counts for accepted controls match persisted records: merge modes retain sentinel plus both unique records, Replace contains only incoming records. Preserve 017 local ownership, 019 placeholder/default/history behavior, stale-write guards and untouched fixed v1. Run targeted backup/core tests and independently review same-record and case/slash-normalization holdouts.

Required result is 100% of the rejection/positive-control matrix, no hidden mutation and independent review. Timing is diagnostic only, not a claimed speed improvement; no dependency, full-library persistent index or architecture expansion. Use the cheap whole-backup linear validation pass with in-memory identity/token maps if adequate.

## Recovery policy and decision

Rejecting a damaged legacy snapshot blocks immediate import, but retains the only original source of recoverable records and prevents the current library being overwritten. A separate explicit recovery workflow could rename commands or assign fresh identities after the user reviews every affected record. That workflow needs its own evidence and authorization; it must not be smuggled into this experiment. A clear error alone may leave nontechnical recovery difficult; record this limitation honestly.

Accept only if the frozen matrix, independent holdouts and required regression tests pass. Reject/revise on silent repairs, disabling all old-schema imports, false positives within one record, incomplete diagnostics or mutation before rejection. Revert scoped product changes on failure; retain baseline and failed evidence. Root owns ledger and final acceptance. Expected effort small, impact high for affected files, confidence high in mechanism, prevalence unverified.
