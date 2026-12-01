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
