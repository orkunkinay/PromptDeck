# 029. Preserve the draft when its saved prompt is deleted elsewhere

Status **Accepted** at `da4fd043d63e500b324885ea39b074a67d937b99`.

## Hypothesis and evidence

When a saved refresh removes the actively edited record, an unsaved draft should remain recoverable until an explicit discard. Preserving that editor as a visibly deleted draft, while preventing ordinary Save, should stop silent loss without resurrecting the deleted record or weakening 024's atomic guard.

Frozen source `c2699c031a910bfc74755a74b78e36ba498ddc90`. Two actual manager tabs in an isolated Chromium extension; the second uses Delete and accepts the native confirmation. Three cases lose all six observed unsaved fields: selected saved prompt with a sibling, newly created prompt with siblings, and the only remaining prompt. The first two silently display a sibling; the last removes the editor entirely. No deletion notice appears. Clean sibling/sole controls produce the expected fallback/empty state. A fresh draft typed on the selected sibling survives usage refresh. [Fixed runner and raw baseline](../evaluations/deleted-editor-draft-v1/).

These are synthetic observations, not real-user feedback or a frequency estimate. The selected record's deletion is legitimate; silently discarding a different tab's unsaved work is the problem.

## Proposed bounded behavior

- Keep a dirty, deleted selected draft visibly mounted with title, body, placeholder definition, variant, version note and minor choice unchanged. Explain that its saved prompt was deleted elsewhere and that its local draft remains here.
- Block ordinary Save. Preserve the original expected baseline and 024's missing-record rejection. Do not recreate a record automatically, add the draft to authoritative search/export lists or substitute a sibling baseline.
- Provide an explicitly named discard-and-continue action. It reads the latest saved list and chooses a real remaining prompt or empty state without writing. A canceled leave action retains the deleted draft.
- A clean externally deleted editor continues the current automatic fallback/empty behavior. Own confirmed Delete remains intentional and must complete normally. Ordinary dirty editors retain current intentional navigation behavior.
- An orphan-only leave guard covers sidebar selection and New prompt: explicit discard proceeds, Cancel keeps the uniquely unrecoverable deleted draft. Keep ordinary dirty-prompt navigation unchanged.
- Browser close/reload warnings and persistent recovery are outside this iteration. The notice must say “Your draft is still in this tab” and explain manual copy/reuse before discarding or closing the tab. Do not promise recovery after reload.
- Hide saved-version rail and saved-prompt Markdown action for the orphan. Library search/export must continue to reflect only real persisted records. No draft-aware export route is introduced.
- Keep intentional local Delete and existing guarded replacement/confirmation coherent. Do not silently recreate the deleted record or mix the orphan into an import/export plan.

The design review fixed sidebar/New prompt discard-or-Cancel handling and excluded browser close/reload. These choices precede any candidate.

## Fixed acceptance criteria

1. All six exact fields survive actual remote deletion in each of the three dirty fixtures. The selected editor does not silently change record or unmount. A deletion explanation and accessible explicit discard action remain visible at desktop and one narrow viewport; focused input remains usable and unobscured.
2. Remote deletion remains committed: the deleted ID is absent, and all remaining records/settings are unchanged. Ordinary Save cannot resurrect it, either by a UI bypass or by a queued stale guarded request. 024 atomic checks and uncertain no-replay behavior remain unchanged.
3. Explicit discard reads the latest list, including changes made after the deletion notice, then adopts an existing prompt or empty state. It performs no write. Keyboard activation works. Canceling an orphan leave keeps the same fields, selection and baseline. The orphan-only guard covers sidebar/New prompt; browser close/reload is explicitly excluded.
4. Both clean deletion fixtures retain automatic fallback/empty behavior without a false dirty warning. Own confirmed dirty Delete works; ordinary intentional selection stays unchanged. The fresh sibling draft survives passive usage refresh. Existing 025 same-record saved-refresh, own acknowledgement/post-submit edits, rail proposals and recovery geometry remain intact. Orphan library search/export/rail/Markdown surfaces must not imply persisted data; normal saved-record surfaces remain unchanged.
5. Independent review challenges selected-with-sibling, last-record, recent-creation, own-delete and leave/recovery controls. Focused tests, typecheck, package/build, existing Chromium smoke, 024 guards and 025 fixed suites pass. Preserve baseline and every failed candidate unchanged.

## Ownership feasibility and alternatives

App currently chooses `prompts.find(selectedId) || prompts[0]` and changes selectedId when a loaded record disappears. PromptEditor treats that as an intentional ID change and adopts the sibling; with no records it unmounts. This bypasses 025's same-ID authoring conflict. The atomic missing-record check in 024 protects persistence but cannot recover an unmounted local draft.

A minimal implementation can retain a separate selected snapshot/tombstone for an unsaved missing record, outside authoritative prompts, search, export and collision data. The editor must receive explicit missing status, not a fallback persistedPrompt. Distinguish passive disappearance from acknowledged own Delete. Keep unrelated authoritative refresh and local rail proposal ownership separate. Avoid copying an orphan into the persisted list merely to keep the editor mounted.

Automatic restoration is rejected: it reverses another tab's explicit deletion and weakens the missing-record guard. A new trash system cannot recover edits that were never saved. Full Save as new or structured draft export is a separate recovery workflow requiring explicit new identity, command-collision behavior and stronger product review; it is not bundled here.

## Recovery limitations and decision gate

Existing backups contain saved state, not the newly typed values. Deletion removes all saved versions; older backups cannot contain the latest unsaved fields. Keeping the form allows manual reuse of visible fields, but is not a durable backup and is not equivalent to a complete recovery workflow. Browser Undo is not established as a reliable multi-field recovery method and must not be promised.

Before implementation, review whether retention plus explicit leave protection is a useful sufficient bounded experiment. If not, preregister the smallest explicit recovery action separately rather than presenting a trapped, unsaveable form as a complete solution. Browser close, reload, crashes and forced termination remain outside this experiment’s in-tab retention guarantee. No adoption, satisfaction or screen-reader claim follows from the baseline.

Rollback should revert scoped UI ownership and leave handling only. No migration, dependency, backend, account, telemetry or clipboard automation is required. Product management owns design approval, acceptance and the RSI ledger.


## External design context

Verified primary documentation, used as design context rather than evidence of PromptDeck demand: [VS Code dirty-write protection](https://code.visualstudio.com/docs/editing/getting-started/tips-and-tricks#_preventing-dirty-writes) blocks a save conflict while leaving unsaved editor content available for an explicit decision. This supports separating draft retention from write authorization; PromptDeck will not add an overwrite resolution action here.

[Obsidian File recovery](https://obsidian.md/help/plugins/file-recovery) uses retained local snapshots. That is a different persistence policy, with storage/retention decisions, and does not justify silently introducing recovery storage in this experiment. A future Save as new or persistent snapshot experiment needs its own identity, storage and validation contract.

## Results and decision

An author can keep using the draft in the same tab after its saved prompt is
deleted. Save is blocked. The notice explains where the draft lives and how to
copy fields before leaving. Sidebar and New prompt ask before discarding it.
Explicit discard reads the saved library before choosing a real record or the
empty state. Later typing during that read keeps the draft in place.

The six frozen browser journeys improved from **3/6 to 6/6**. All six fields
survived in each of the three dirty deletion cases. The nine supplemental
checks improved from **1/9 to 9/9**. They verified clean and own deletion,
navigation, a held Save, typing during discard and unobscured focus at 1,280,
640 and 375 pixels. Independent Chromium checks improved from **14/15 to
15/15** after the candidate corrected a misleading Saved indicator when an
author restored the former field values. A held Save never recreated the
deleted ID. True IndexedDB state, actual JSON export, sidebar, Markdown and the
version rail kept the deleted record out of saved surfaces.
[Browser evidence](../evaluations/deleted-editor-draft-v1/) ·
[375-pixel editor screenshot](../evaluations/deleted-editor-draft-v1/final-recovery-375.png)

The exact build passed 225 unit tests, 12 Chromium smoke tests, both
typechecks, CLI and VS Code builds, production browser build and package policy.
Six optional IndexedDB unit cases were skipped. Native 024 stale Save passed
1/1 and 025 fixed draft passed 6/6. Fixed v1 held at search 9/10, CLI 4/4 and
browser 6/6. The draft lives only in the active tab. Browser reload and close,
automatic recovery of hidden version metadata, and assistive-technology task
completion remain outside the validated outcome.

## Preregistered replay and ownership holdouts

Before implementation, [candidate controls](../evaluations/deleted-editor-draft-v1/controls.mjs) and [replay adapter](../evaluations/deleted-editor-draft-v1/replay.mjs) are frozen separately from prose. The replay accepts only the main tab's one intentional draft departure in the original six-observation fixture. It does not change the frozen runner, fixtures, results or baseline.

Nine supplemental controls establish native Cancel sidebar/New behavior, latest-survivor keyboard discard with zero writes, own Delete, a pending guarded Save raced with actual remote deletion, pending discard ownership and three focused viewport widths. The baseline passes only own Delete, 1/9. For a delayed discard read, either temporarily disable form edits or retain later input with explicit recovery; silently adopting an older discard request over subsequent input is not acceptable. Both valid implementation choices are fixed before candidate outcomes. Independent holdouts should probe a live selected-ID change while that read is pending, and intentional local replacement without leaking the orphan into saved data.
