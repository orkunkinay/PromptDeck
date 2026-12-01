# Concurrent editor draft v1

Frozen synthetic actual Chromium evidence, not real-user feedback. Source `29efd16f40b51f52bdd03ce8665842d398f24444`; existing isolated build `/tmp/pd-authoring-024-m6QXHN/dist`. This intentionally matches the 024 original observation; rerun unchanged against accepted 024 before implementing 025 to distinguish the atomic guard's effects. No production changes, user profile, clipboard or full build.

Reproduce: `node .product/evaluations/concurrent-editor-draft-v1/run.mjs <extension-dist> <revision> [/tmp/screenshot.png] > /tmp/draft-result.json`.

The embedded fixture is frozen: one selected prompt with a subject variable and variant, plus a separate seed prompt for unrelated updates. Each scenario resets storage in its disposable profile. Selection waits for BOTH exact expected saved title and body, and every remote save uses a second real manager tab. A fixed 500ms observation window captures refresh without waiting for the destructive result being tested. Runtime fixture setup is synthetic; editing and Save use actual interfaces.

[Baseline](baseline.json), approximately 5 seconds:

- Dirty same-record refresh: 0/6 fields preserved (title, body, placeholder default, variant name, changelog, minor checkbox). Saved record is the remote version; no conflict explanation/discard action appears in recorded visible text.
- Clean same-record refresh adopts remote title/body.
- Unrelated record update preserves all six selected draft fields.
- Own save/reload persists submitted title/body/default/variant. Note and minor reset after acknowledged save as current normal behavior.
- Rail-local v1 label edits save successfully without an external-conflict indication.
- Edit during pending own Save: later title/body are lost after delivery completes. This scenario delays callback-aware runtime delivery in the isolated page only. It is not native network timing; the remote-write race remains in 024.

Raw records preserve before/after six-field snapshots, remote/saved records and visible text. Baseline screenshot is `/tmp/pd-025-baseline.png` (diagnostic only, not required by evaluator). The fixed harness does not yet exercise a discard action because baseline has none; candidate/independent harness must add that observer separately without changing these source fixtures or results. Existing passive nine controls, pending/error indicator checks and 024 race suite remain unchanged guards. Rail label is a positive sample, not comprehensive rail proof; require independent default/restore/delete checks before acceptance.

The unchanged probe reproduced both draft-loss cases against accepted guarded
Save `17b999a`. The atomic guard protects persistence and provides the starting
point for measuring editor draft ownership. [Guarded baseline](guarded-baseline.json)

## Accepted candidate and preserved challenges

Final source `96f42313b1e582600d4d1e6de82ed0a3b32b8590`. `final-fixed.json` is the untouched `run.mjs` output against that exact isolated archive. Six same-record fields and six unrelated-record fields remain; submitted title/body/default/variant persist through own Save/reload. Post-submit title/body remain unsaved until the next action. Note/minor reset only when unchanged since submission.

`candidate-controls.mjs <dist> <revision>` adds fresh latest-read keyboard recovery after a second remote save and an explicit next Save that preserves v2 and creates v3. Results: `final-controls.json`, 2/2. `focused-recovery.mjs <dist> <revision> [/tmp/screenshots.png]` tests 1280/640/375 with a focused Changelog input, selection preservation, complete action/notice viewport bounds, non-overlap, and keyboard recovery without writes. Results: `final-focused-recovery.json`, 3/3. `viewport-recovery.mjs` retains the separate lower-variant-input observation. All use disposable synthetic profiles and existing playwright-core.

Preserved first failures:

- `first-candidate.json`: initial core candidate; `independent-rail-loss-first.json` demonstrates subsequent real rail-label loss after usage refresh and a second rail edit.
- `first-viewport-before.json`: recovery action above viewport, 0/2. `first-sticky-only.json`: desktop fixed, narrow scroll owner still wrong, 1/2.
- `focus-obscured-before.json` and `independent-visual-obscured.json`: sticky warning can cover focused note at 375 even though focus identity and basic banner bounds pass. [Obscured input](focus-obscured-375.png), [final visible input](focus-visible-375.png).

Independent evidence: core baseline 0/5 to final 5/5, mixed rail final 4/4, rail follow-up 1/2 to 2/2, final visual/keyboard 6/6. Raw `independent-*.json` and four corresponding `independent-*.mjs` scripts preserve their fixtures. Run independent scripts from repository root with `<dist> <output-json>`. Logic final evidence is from 5f50662; subsequent revisions change recovery geometry only, verified independently on final96f4231. Historical temporary paths in raw output are provenance, not prerequisites.

`passive-controls-c013.json` preserves the unchanged older passive suite: first nine acceptance controls pass. Its tenth historical observation expects the old destructive concurrent-edit boundary and now fails because the draft is retained. Do not label that obsolete destructive outcome an acceptance guard or silently rewrite its result.

`verification.json` records exact integrated final gates: 222 passing units, six optional IndexedDB skips, 12 Chromium smoke, typecheck/browser and CLI build/package, and unchanged frozen search 9/10, CLI 4/4, browser 6/6. No benchmark thresholds changed. All remaining browser workloads/profiles were closed before the next paired workflow timing run. Delegated token/cost totals were unavailable and are not estimated.
