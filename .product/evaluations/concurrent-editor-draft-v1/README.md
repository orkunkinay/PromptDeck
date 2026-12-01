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
