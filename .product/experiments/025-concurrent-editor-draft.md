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

## Results and decision

**Accepted after independent challenges.** Source `46d5bd2` retains dirty same-record drafts and adds an explicit fresh-read recovery. It returns the acknowledged own Save to the editor, retains post-submit input, and rebases its version history so the next explicit Save extends the acknowledged version. Submitted note/minor choices reset when unchanged; newly edited values remain. Rail mutations are temporarily disabled while Save is pending, leaving ordinary form fields editable.

The unchanged fixed suite reproduces the 024 guarded baseline loss, then completes at final `96f42313b1e582600d4d1e6de82ed0a3b32b8590`: all six dirty fields survive same-record and unrelated refresh; clean refresh adopts saved data; own Save/reload and rail label Save work; post-submit title/body survive. Additional actual UI controls verify keyboard discard after a second remote change with no write, and a following explicit Save creates v3 while preserving acknowledged v2. The 024 guard and no-replay contract remain intact.

### Rail challenge

Independent review found a real first-candidate loss: rename v1, receive usage invalidation, rename v2, Save. The parent reload hid the pending v1 label, and the next rail proposal restored its persisted Original value. This was not merely a display issue. Revision `5f50662` keeps explicit rail version/default proposals in the displayed map across refresh while the authoritative persisted map updates separately. A successful acknowledged Save or successful explicit fresh read clears the proposal. Failed reads do not discard it. The frozen follow-up improves from 1/2 to 2/2, including both visible and persisted labels with usage intact. Mixed rail label/default/restore/delete controls pass 4/4; deleting the current default intentionally adopts the remaining default content, while deleting older history preserves unrelated local fields.

### Visible recovery and focused input challenge

The first banner existed in the DOM but was above the viewport while editing lower fields: actual recovery geometry failed 0/2 at 1280/640. A sticky banner alone improved to 1/2 because the narrow layout scrolls its outer manager, while the inner main pane still formed a non-scrolling sticky ancestor. Revision `c013f40` scopes a clip/visible overflow correction to narrow panes containing the conflict notice. Normal compact layout and sidebar behavior retain their previous overflow rules.

Independent review then found that at 375 pixels the sticky notice fully covered the still-focused version-note input. Focus identity alone was misleading evidence. Revision `96f4231` measures actual overlap when the notice appears and adjusts only the actual overflowing ancestor just enough to reveal the focused field. It does not move focus or change its selection. Temporary scroll padding supports subsequent navigation and is restored when the notice resolves. Final actual 1280/640/375 checks pass with full notice/action visibility, non-overlapping focused input, preserved values/selection, and keyboard recovery. [Before/after screenshots and raw evidence](../evaluations/concurrent-editor-draft-v1/).

### Final verification

Independent core controls improve from 0/5 to 5/5, mixed rail 4/4, rail follow-up 2/2, and final visual/keyboard checks 6/6. The exact integrated final source passes 222 unit tests with six optional IndexedDB skips, all 12 existing Chromium smoke tests, typecheck, browser and CLI builds/package checks. Frozen product results remain search 9/10, CLI 4/4 and browser 6/6. The nine original passive acceptance controls pass. Their untouched tenth historical observation expects draft destruction and now reports false because that destruction has been fixed; its raw output and criterion remain unchanged. No benchmark was weakened.

## Learning and limits

Keep authoritative persisted state, local rail proposals and editor draft lineage distinct. A successful acknowledgement establishes the next save baseline, not evidence that later input was persisted. Ordinary stale Save protection still comes from 024's atomic repository comparison; conflict recovery never silently upgrades the expected state.

For notices that arrive during editing, DOM visibility and focus identity are insufficient. Measure viewport intersection and actual focused-field overlap at narrow widths, then exercise the recovery key. Preserve failed candidates and strengthen independent observations rather than claiming that a visible DOM node establishes usable recovery.

These are synthetic browser outcomes. Real-user frequency, adoption, satisfaction and screen-reader behavior remain unverified. Intentional prompt switching keeps its existing behavior; cross-record draft persistence and automatic conflict merging remain outside scope. No dependency, account, backend, telemetry or automatic replay was introduced. Scoped source commits are `46d5bd2`, `5f50662`, `c013f40` and `96f4231`; the experiment can be reverted without a data migration.
