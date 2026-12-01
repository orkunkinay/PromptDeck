# 025 — Preserve drafts during same-record saved refresh

Status: preregistered; no product edits. Scope is UI draft ownership, separate from 024 atomic stale-save protection.

## Hypothesis and fixed evidence

When another manager saves the selected prompt, automatically replacing a dirty local editor destroys reusable work. Retaining that draft with a visible conflict and one explicit discard-and-load action should preserve it without silently overwriting remote authoring. No per-field merge, trash/history store, clipboard feature or new dependency is needed.

[Fixed suite](../evaluations/concurrent-editor-draft-v1/README.md) and [baseline](../evaluations/concurrent-editor-draft-v1/baseline.json): actual isolated Chromium, frozen source `29efd16f40b51f52bdd03ce8665842d398f24444`. Remote actual two-tab Save replaces all six local unsaved fields. Clean refresh, unrelated refresh and own save are positive controls. Synthetic delayed own Save also replaces post-submit title/body edits. Earlier ambiguous unrelated-selection runs are not counted as product failures; this probe explicitly waits for exact selected title AND content. No real-user demand/adoption claim.

Before 025 implementation, repeat this frozen probe against accepted 024. Keep both raw outputs: atomic stale rejection may change UI state, but must not be assumed to solve automatic draft reset.

## Predeclared acceptance

1. Actual second-tab authoring Save while local title/body/default/variant/note/minor are dirty retains all SIX exact values after refresh. Show a visible, understandable same-prompt saved-change explanation and named explicit `Discard draft and load saved` action (equivalent clear wording allowed). Conflict must remain visible while editing; no false Saved indication. Runtime usage/settings/object identity alone do not create conflicts.
2. Before any user resolution, remote record after refresh is deeply identical to its saved snapshot. Local ordinary Save must not bypass 024's atomic stale guard: either disabled with a clear recovery explanation or rejected explicitly without mutation. Do not automatically upgrade dirty expected state and overwrite remote content. Preserve remote version IDs/content and usage metadata.
3. Explicit discard action reads/adopts the latest authoritative saved record (including a second remote change during conflict), resets draft state to it and clears the conflict. Its name must communicate loss of local edits. It must not write anything. Verify persisted remote record/settings remain unchanged and editor title/body/default/variant reflect the newest record. Keyboard activation and accessible name are required. No hidden automatic reload or invented merge.
4. Clean same-record refresh still adopts remote authoring without conflict. Dirty unrelated-record refresh retains all six local fields and creates no conflict. Existing nine passive refresh controls, usage badges/counters, recent-save dirty feedback and 008 pending/error status behavior remain unchanged. Intentional prompt switching keeps its existing behavior; cross-record draft persistence is outside scope.
5. Successful own Save must not appear as an external conflict. When unchanged since submission, acknowledge normally and reset ephemeral note/minor as today. If the user edits while Save is pending, retain the newer local draft/dirty feedback when the submitted snapshot is acknowledged; do not replace it with the older request. The successful request becomes the persisted baseline, not proof that later input was saved. A subsequent explicit Save should persist that retained draft once without stale self-conflict. No automatic retry after uncertain delivery (024 remains authoritative).
6. VersionRail local label/default/restore/delete operations are local draft proposals, not external refreshes. Do not create self-conflicts or silently discard rail proposals; keep normal saving and default/version behavior. Independent review must exercise these four rail controls alongside mixed editor fields. Do not infer safety from comparing parent prompt object identity: rail currently mutates that parent locally.
7. Hold original frozen criteria and outputs. Targeted manager/runtime tests, typecheck, build/package policy, existing Chromium smoke, 024 atomic stale-save checks and untouched fixed v1 must pass. Independently review actual two-tab, explicit discard, second-remote-change, post-submit edit and rail controls before acceptance.

All applicable checks must pass; no partial six-field score is acceptance. No latency improvement claim: fixed observation waits are event-settling bounds, not user-time measurements. Runtime/profile effort is modest; metrics include retained fields, remote equality, visible recovery and control success, not feature/commit counts.

## Mechanism limits and decision

Keep a stable persisted authoring baseline and distinguish own acknowledged payload from external authoring and local draft mutations. Reuse 024's ownership contract where appropriate; do not weaken it. Avoid treating a changed baseline as automatic permission to save dirty data. A single clear discard/load recovery is sufficient; concurrent automatic merging is deliberately excluded.

Expected effort medium; confidence high in measured loss mechanism, user frequency unknown, regression risk moderate around Save acknowledgment and rail ownership. Reject/revise if draft loss, false conflicts, stale overwrite or hidden discard persists. Revert scoped production edits on failure, retaining evidence. Root owns acceptance and ledger. A failed narrow implementation should produce a learning record rather than broaden scope to multiple conflict-resolution features.
