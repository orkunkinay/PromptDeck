# Deleted editor draft v1

Frozen read-only synthetic actual Chromium baseline at `c2699c031a910bfc74755a74b78e36ba498ddc90`. Uses a tracked-source production build, fresh disposable extension profile and synthetic records. The second real manager tab selects the record, clicks Delete and accepts the native confirmation. No user profile, OS clipboard or real library is touched. Profile/browser cleanup runs on success and failure.

```sh
node .product/evaluations/deleted-editor-draft-v1/run.mjs /absolute/isolated/dist REVISION [/tmp/screenshot-prefix] > /tmp/deletion-result.json
```

Requires the existing playwright-core and installed Chromium; no installation is needed. Baseline fixture/setup follows concurrent-editor-draft-v1 but adds actual deletion rather than authoring Save. Selection waits for exact title and body. The fixed 500ms observation window captures the actual outcome without waiting for the destructive result. Timing is settling, not human task time.

`baseline.json` preserves six observations:

1. Dirty selected saved record with a sibling: six fields disappear and sibling is selected, no notice.
2. A new draft on an explicitly selected sibling survives passive usage; this control is intentionally selected so it remains meaningful after automatic fallback policy changes.
3. Clean selected deletion with a sibling: automatic fallback control.
4. Actual New prompt creation, then six dirty fields, then remote deletion: six fields disappear and sibling is selected.
5. Dirty only record deleted: editor unmounts to empty state, six fields disappear.
6. Clean only record deleted: automatic empty-state control.

Raw snapshots include title/body/default/variant/note/minor, editor presence, selected command, alerts, visible text and saved records. `provenance.json` records exact source and runner hashes. Historical temporary paths in JSON are provenance, not prerequisites.

No product modification or improvement is claimed. The bounded 029 design is approved for preregistration; product implementation has not started. Sidebar/New prompt departure will require explicit discard or Cancel only for the deleted dirty draft. Browser close/reload warnings and persistent recovery are excluded. The fixed baseline demonstrates a different ownership boundary from 025: record disappearance becomes an ID switch or unmount. 024 still prevents stale writes to a missing record but cannot retain removed UI state. Recovery, canceled/confirmed leave, own deletion and narrow-focus checks must be added as candidate/independent controls without weakening these fixtures or overwriting baseline.

## Candidate-compatible replay and fixed supplemental controls

The frozen `run.mjs` and `baseline.json` remain untouched. After the first dirty-deletion observation, the frozen runner deliberately selects the sibling to start a separate fresh-draft control. A protected candidate can correctly require confirmation at that transition. `replay.mjs` attaches a native-dialog listener to the main manager tab and explicitly accepts the first draft/discard confirmation for that one intentional transition. Unexpected further main-tab dialogs are dismissed and logged; peer deletion confirmations retain the frozen runner's own handling. Adapter diagnostics go to stderr, leaving its six observation records on stdout unchanged.

```sh
node .product/evaluations/deleted-editor-draft-v1/replay.mjs DIST REVISION [/tmp/screenshot-prefix] > /tmp/deletion-replay.json 2> /tmp/deletion-replay-dialogs.json
node .product/evaluations/deleted-editor-draft-v1/controls.mjs DIST REVISION [/tmp/screenshot-prefix] > /tmp/deletion-controls.json
```

`replay-baseline.json` completes the six frozen observations against c2699c0. No main leave confirmation exists in that unsafe baseline. The adapter's first-confirm restriction does not change baseline behavior; its restricted candidate-confirm branch awaits candidate evaluation.

`controls.mjs` contains only helpers it uses. Before any implementation, the baseline scores 1/9 in `controls-baseline.json`; own confirmed Delete is the positive control. The nine frozen candidate expectations are:

1. Cancel sidebar departure presents a native draft confirmation, keeps all six fields and changes no records.
2. Cancel New prompt likewise retains the draft and creates no record.
3. Keyboard discard reads a survivor changed after the deletion notice, adopts its latest title/body, sends no write message and leaves persisted records deeply identical.
4. Own confirmed Delete completes and shows the real sibling without an orphan action.
5. A held guarded Save raced with actual remote deletion never resurrects the ID; the six local fields remain with explicit recovery, and remaining records are unchanged.
6. While discard's authoritative list read is held, either form editing is disabled until it completes, or later input remains with explicit recovery. An editable late draft must not silently disappear. Neither branch writes records. These two acceptable ownership mechanisms are declared before candidate results.
7–9. At 1280, 640 and 375 pixels the entire deletion notice and recovery action fit the viewport, remain clear of the focused version-note field, and preserve focus and all six values. Screenshots are optional diagnostics, geometry is recorded numerically.

All profiles close in finally. Clipboard is untouched. Native confirmation handling is explicit and role-specific; these are synthetic interactions, not human consent or user satisfaction evidence. The supplemental runner does not replace six frozen observations or the full library search/export/rail/Markdown checks in the preregistration. Independent review should additionally challenge read completion after a deliberate selection change, own confirmed replacement, and saved-library surfaces while the orphan is retained.

## Accepted result

Run `node .product/evaluations/deleted-editor-draft-v1/check.mjs REPLAY_JSON`
to score the six frozen journeys. Final source `da4fd04` scores 6/6 against
3/6 before the change. The supplemental suite scores 9/9 against 1/9. The
independent suite confirmed the misleading Saved badge in the first candidate
and passed all 15 checks after the revision. [Final replay](final-replay.json) ·
[Supplemental checks](final-controls.json) · [Build verification](verification.json)
