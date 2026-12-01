# 035. State the actual scope of library deletion

Status **Accepted** at `8b3da012eabe32f79240e96b98b1d88a4e7a1e87`.

## Evidence and hypothesis

O35's preserved discovery at `3d5526643852529ab5f46df80e0e8ae342bf0c8e` records eight structural observations from actual import, native confirm/cancel, deletion, reload and safety-copy download. `Delete all data`/`Delete all PromptDeck data from this browser?` actually clears library prompts while retaining exact settings, seeded metadata and the downloadable pre-import copy. Existing recovery value should remain; expanding physical deletion merely to fit broad copy is outside scope. The original discovery's eight observations stay unchanged and are not the new suite's score.

Supplementary [actual draft-discard discovery](../evaluations/library-delete-scope-v1/draft-discard-discovery.json) confirms that accepting the existing action discards both an edited saved-prompt form and an edited tab-local new prompt. Both become an empty editor/library after reload, retaining settings and exact copy bytes. A clean no-copy control stays empty without creating a copy. These are synthetic observations, not human privacy expectations or frequency estimates.

Hypothesis: label the existing action `Delete all library prompts`; clean confirmation is exactly `Delete every prompt and version in the current library?`. If the current tab has an edited draft that this action will discard, use exactly `Delete every prompt and version in the current library and discard this tab’s draft?`. No separate draft confirmation, data-store deletion, migration, reset or recovery policy is introduced. Untouched forms retain ordinary wording. Existing saved/staged draft detection must describe the actual pending loss, not imply every draft is persisted.

## Fixed scope and validation

The [six fixed journeys](../evaluations/library-delete-scope-v1/) separately score clean cancel, clean confirm with recovery copy, no-copy confirm/reload, 390px keyboard cancel, saved-dirty cancel/confirm and staged-dirty cancel/confirm. Each captures genuine before/after records/settings, exact stored copy and read-only seeded metadata. Confirmed deletion must remove every current prompt/version immediately and after reload; cancellation must retain exact data and edited fields. Settings, seeded marker and pre-import bytes remain independent and unchanged; a retained copy must still download exactly. A no-copy state must remain absent and not reseed examples.

All six named cases must pass, using actual native dialogs and downloaded bytes. Wording checks are separate from behavior checks, so baseline can exhibit correct narrow deletion while failing truthful copy. The driver may activate the old accessible label to observe baseline behavior, but scores only the new exact label/confirmation. Dirty disclosure is required only for the two empirically verified edited-form cases. No source mutation or fault injection drives deletion. Use disposable synthetic profiles only; no system clipboard or user data. Preserve original discovery and every failed candidate; do not compare six journeys with eight discovery observations as a pass-rate improvement.

Independent review must challenge clean-vs-dirty wording, cancel, all-version removal and retained data. Run focused tests, typecheck/build/package/browser smoke and 029/033 current-tab ownership controls as appropriate. Revert scoped strings/conditional disclosure if rejected. This is library deletion, not physical sanitization: no secure-erasure, exported-file deletion, full extension reset, cross-tab draft wiping, adoption or discoverability claim is made.

## Frozen baseline

[Actual six-case baseline](../evaluations/library-delete-scope-v1/baseline.json), audited `3d5526643852529ab5f46df80e0e8ae342bf0c8e`: **0/6** because only the required new wording checks fail. Current deletion, cancellation, no-reseed, exact settings/meta/copy retention and download checks all pass, including saved/staged draft discard and narrow keyboard activation. No observer error or product edit occurred. The raw genuine before/after records are independent of the original eight-observation discovery, which remains unchanged.

## Results and decision

**Delete all library prompts** names the saved library as the target. The
native confirmation names its prompts and versions and discloses the active
draft when the action would discard it. This uses one existing confirmation.
Apple's alert guidance favors specific, succinct text for destructive actions.
W3C's error-prevention guidance includes reviewing and confirming actions that
can cause mass data loss. [Apple alert guidance](https://developer.apple.com/design/human-interface-guidelines/alerts) ·
[W3C data error prevention](https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html)

The exact paired run improved **0/6 to 6/6** journeys and **31/47 to 47/47**
assertions. All 31 existing deletion, cancellation, retained-state and keyboard
checks passed on both builds. The new 16 checks verify the wording. Independent
Chromium passed **4/4**, including metadata-only edits, a staged draft, exact
download of the pre-import copy after deletion, and keyboard access at 390 pixels.
[Fixed results](../evaluations/library-delete-scope-v1/candidate.json) ·
[Independent review](../evaluations/library-delete-scope-v1/independent-review.md)

The exact build passed 230 unit tests, 12 Chromium smoke tests, both typechecks,
production browser build, package policy and CLI and VS Code builds. Eight
optional IndexedDB cases were skipped. Backup access passed 4/4 and the
pre-import recovery suite passed 7/7. Fixed v1 remained search 9/10, CLI 4/4
and browser 6/6. These synthetic measurements establish the stated scope.
Human comprehension and assistive-technology task completion remain unmeasured.
