# Workspace settings failure feedback

Separate frozen diagnostic for O71. At 1280 × 900 and 640 × 600, reject a trusted edit's single synthetic settings save before dispatch. The actual Workspace should keep the typed trigger and focus, display one accessible alert in its own card, and offer an edit-to-retry instruction. Record the alert's bounds, clipping and top-layer hit separately. A genuine second edit should save through the real background and remove the error. The previous build's generic Backup/editor messages remain visible in the report for comparison.

Synthetic, isolated headless Chromium only. The test reads the genuine saved preference before failure and after retry. No native UI, real clipboard or existing profile. This diagnostic measures control placement and recovery, with no claim about natural error frequency or screen-reader speech.

```sh
node .product/evaluations/trigger-typing-v1/failure-feedback/run.mjs EXACT_SOURCE EXACT_REV OUTPUT.json
```

## Viewport comparison

At both original viewports, the first Workspace-local alert was accessible and
actionable in the card. The measured top bounds were 960 px and 727 px,
below both viewports. Keep those results. The separately frozen
`run-v2.mjs` uses a trusted click before filling the actual trigger, verifies
that the starting field is visible and frontmost, and requires the full
alert in the viewport without an additional scroll or focus move after the
rejection. Compare the alert below the controls with the alert immediately
after the Workspace heading.
