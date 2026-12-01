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

## Results and decision

**Accepted.** Implementation `37c1c6b` compares the selected prompt's authoring snapshot and ignores the usage metadata for reset decisions. The manager displays live usage and includes the latest observed usage metadata in the save payload. Settings and authoring paths still use existing runtime and storage contracts.

| Chromium result | Before | After |
| --- | ---: | ---: |
| Original create, settings and usage title/body trials | 0/9 | 9/9 |
| Independent acceptance holdouts | 3/9 | 9/9 |
| Genuine same-prompt save from a second tab updates the clean editor | Pass | Pass |
| Genuine same-prompt edit replaces an unsaved draft | Observed | Observed |

The independent review used distinct built extensions and fresh Chromium profiles. It checked variant-only, placeholder-only, version note and minor-edit state, usage badges, usage and host statistics after save, durable editor content after reload and deliberate prompt selection. The genuine concurrent authoring observation is excluded from the improvement count. The original and independent probes and raw synthetic observations are in [browser journeys v1](../evaluations/browser-journeys-v1/).

Production build, package validation, typecheck and 12 extension smoke tests passed. A clean tracked archive passed 153 unit tests, with four existing optional IndexedDB tests skipped. The experiment addresses passive refresh, while an external substantive save can still replace an active local draft. This pass also leaves deliberate navigation and edits during a genuine in-flight save for separate investigation.

## Learning and next step

An apparently harmless reference change can destroy user work. Test usage through save and reload instead of stopping after visible fields survive the refresh. Keep independent holdouts for metadata-only editing because the existing save indicator does not measure every authoring field. Test real cross-tab saving alongside direct storage invalidation.

The next browser experiment should test recovery from a palette miss, including interference with host keys and the risk of submitting a literal trigger. Separately validate CLI strict rendering with missing values using an isolated file library. The [methodology record](../rsi/methodology.md) captures changes to benchmark assertions and ledger evidence verification.
