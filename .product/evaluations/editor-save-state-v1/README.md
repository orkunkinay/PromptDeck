# Editor save state baseline

Run `node .product/evaluations/editor-save-state-v1/run.mjs ./dist` from the repository with built extension and Playwright Chromium. The probe loads a seed prompt in a disposable profile, one fresh page load per observation. It records the displayed save state before and after a title, variant or placeholder-only edit.

The title control correctly switches to Unsaved changes. Variant rename, variant add, placeholder default and placeholder input type each still show Saved after an edit. The observation describes immediate visual feedback in the synthetic browser. [Recorded observation](baseline.json)
