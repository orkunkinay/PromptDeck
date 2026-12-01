# 002. Preserve browser editor drafts through passive refresh

## Preregistered hypothesis

If the editor resets only when the selected prompt's authoring snapshot changes, it can keep local edits through passive refreshes. Chrome runtime and storage reads create new object references even when the selected prompt's saved contents are identical. Usage updates change counters while leaving the authoring snapshot intact.

## Baseline and challenge

An isolated Chromium profile lost unsaved title and body in 9/9 synthetic runs. The three triggers each reproduced 3/3 times: typing immediately after “Created locally,” changing settings, and recording usage. After 350 ms the inputs reverted to the stored title/body. The library still held the prior snapshot. A save clicked after that reset can report success for the prior text.

This supersedes empty-palette keyboard recovery in priority because it can erase typed work during ordinary passive refreshes, including from another tab. The experiment is limited to passive refresh. Keep existing behavior for an intentional prompt switch or a genuinely changed authoring snapshot. Concurrent authoring conflict resolution and switching away with unsaved edits deserve separate evidence and design.

## Acceptance criteria

- In the fixed real-extension reproduction, all nine title/body drafts survive the same passive refresh windows.
- A settings or usage refresh preserves variant, placeholder and version-note inputs already entered on the same prompt.
- Usage counters still update in a clean or edited manager. Saving the edited draft after an observed usage refresh persists its title/body and the refreshed usage metadata.
- An ordinary save persists after reload, deliberate prompt switching shows that prompt's fields, and a clean editor reflects a genuine same-prompt update from another manager tab.
- Compare only the selected authoring snapshot. Maintain existing state invalidation and normal persistence paths. No migration, dependency or safeguard change.
- Independent reproduction must verify the baseline and candidate, and challenge the known concurrent-edit boundary.
