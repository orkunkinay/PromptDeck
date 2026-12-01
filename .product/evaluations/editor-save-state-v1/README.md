# Editor save state baseline

Run `node .product/evaluations/editor-save-state-v1/run.mjs ./dist` from the repository with built extension and Playwright Chromium. The probe loads a seed prompt in a disposable profile, one fresh page load per observation. It records the displayed save state before and after a title, variant or placeholder-only edit.

The title control correctly switches to Unsaved changes. Variant rename, variant add, placeholder default and placeholder input type each still show Saved after an edit. The observation describes immediate visual feedback in the synthetic browser. [Recorded observation](baseline.json)

The candidate at `3d1ed70` runs the unchanged five scenarios and shows Unsaved changes after each edit. Its artifact records the probe checksum and source checksums. The original probe measures the immediate indicator only. Focused manager tests and independent browser cases additionally cover restoring authored values, ignoring timestamp-only differences, successful save/reload, stale success notifications, pending/error priority and passive refresh. [Candidate](candidate.json)
