# Independent bulk deletion ownership review

Recommendation: **accept bounded independent correctness scope**, with the explicit native-modal observer limitation below. Exact source `5d6245396c4fe697e62b84cc874c857b3ea243fb`, production archive `/tmp/promptdeck-036-final-H9FZlC/dist`. Product management owns overall acceptance and the separate fixed seven journeys/regression gates. [Raw main result](independent-candidate.json), [targeted supplements](independent-supplement.json), [artifact provenance](independent-provenance.json).

Five executable main groups pass. A sixth attempted B UI while A's native confirmation was open cannot execute under this Chromium modal and is recorded as an infrastructure limitation, not a product failure or a pass. Two targeted additional controls pass. These counts are not merged into a fictitious complete six-case score.

## Frozen loaded scope and transaction

Source inspection confirms the operation captures `persistedPrompts` from the manager's displayed authoritative list at activation, before native confirmation. It does not use local rail overlays, staged records, a refreshed expected set after consent, or an unlimited future saved set. This list may legitimately be stale; the response is rejection and read-only reconciliation for a new explicit decision, rather than expanding consent. Actual requests preserve that captured expectedPrompts.

The existing 007 `replaceAll` compares full saved snapshots inside its read/write transaction before clearing. No replacement transaction or timestamp-only shortcut was introduced. Runtime transport already excludes guarded replacement from automatic retry.

- Actual B sibling deletion after A confirms but before dispatch causes stale rejection. Remaining records/settings/raw safety string are deeply identical before and after release. Exactly one guarded request is observed, with visible changed-library/new-review feedback.
- A targeted actual B minor Save under an explicitly fixed worker clock changes content while preserving the original updatedAt exactly. The held delete rejects and retains the exact new records, settings and raw copy. This is a synthetic same-timestamp variant of an actual manager Save, not a claim about native wall-clock behavior.
- A separate native-worker IndexedDB mutation changes content without changing updatedAt while A's real native dialog is still open. After acceptance, the request still carries the old displayed snapshot and rejects without mutation. This is a transaction-level observer mode, expressly not represented as a successful second-tab UI interaction during the modal.

## Local draft ownership

The main runner challenges post-confirmation edits to aliases/version note on the same saved ID, so matching ID/body alone cannot pass. Those newer fields survive successful old deletion as an in-tab deleted draft; no record is resurrected. A different later stage remains visible and absent from storage. Settings and exact safety bytes remain unchanged.

The positive pair confirms unchanged authorized saved and staged drafts do clear under the original exact 035 dirty confirmation. The guard therefore does not turn an explicitly approved unchanged stage into an untouchable draft. Source inspection confirms cleanup compares the same editor snapshot function/lineage and exact captured local snapshot before clearing it; a changed snapshot or different lineage prevents retargeting cleanup. These observations cover the tested title/body/command/aliases/note fields; broader variable/variant ownership remains in the coordinator's fixed suites.

## Real commit, notification failure and lost reply

One control injects a one-shot failure into the real background state-notification call after the actual transaction clears the library. Its native reply contains the known committed-error contract. The reply is held while B actually creates and saves a new record. Delivering that known error reconciles without replay, preserves B/settings/raw copy, and visibly states that deletion happened but the manager-tab update failed.

Another control holds an actual successful native reply after committed deletion. B saves a new record before the callback is delivered under an explicitly simulated transient lastError. The native success and empty pre-B state are recorded. The UI reports outcome uncertainty and review, rather than claiming no commit. Exactly one guarded replacement is sent; recovery preserves B and does not issue a second broad wipe. These are injected observer failures, not production incidents.

## Limitations and observer corrections

The prepared main control attempted actual B Save while A's native dialog was open. Chromium blocked the Save interaction and it timed out. That result remains in `independent-candidate.json`; it was not quietly moved to a different window or relabeled a pass. The native-worker during-dialog supplement provides separate scope evidence, and the actual two-tab fixed-clock Save after confirmation separately covers the same-timestamp update. Neither removes the direct UI-modal limitation.

The initial run stopped on an ambiguous New prompt selector after deletion left an empty library: both sidebar and EmptyState buttons have that role/name. The corrected runner uses the sidebar's explicit aria-label. The original script and error are preserved in `independent-initial-run.mjs` and `independent-initial-observer-error.txt`. Fixture values and expected outcomes were not relaxed. Partial first-run passes are not claimed. Only targeted supplements followed; the whole suite was not rerun to select favorable results.

## Reproduction and closure

From repository root:

```sh
node .product/evaluations/bulk-delete-ownership-v1/independent-run.mjs DIST /tmp/independent-bulk.json REVISION
node .product/evaluations/bulk-delete-ownership-v1/independent-supplement.mjs DIST /tmp/independent-bulk-extra.json REVISION
```

Each runner uses existing playwright-core/Chromium and disposable synthetic profiles, closing them in finally. The supplemental worker clock is restored immediately after actual B Save. No product source, user profile, OS clipboard, dependency or saved user library changes. All browsers/workloads are closed. No CPU, latency, adoption, secure-erasure, screen-reader or full-reset claim is made. Native Cancel, further same-ID/usage/rail cases and all fixed seven journeys remain separate coordinated acceptance gates.
