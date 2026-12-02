# Workspace settings failure feedback

Separate frozen diagnostic for O71. At 1280 × 900 and 640 × 600, reject a trusted edit's single synthetic settings save before dispatch. The actual Workspace should keep the typed trigger and focus, display one accessible alert in its own card, and offer an edit-to-retry instruction. Record the alert's bounds, clipping and top-layer hit separately. A genuine second edit should save through the real background and remove the error. The previous build's generic Backup/editor messages remain visible in the report for comparison.

Synthetic, isolated headless Chromium only. The test reads the genuine saved preference before failure and after retry. No native UI, real clipboard or existing profile. This diagnostic measures control placement and recovery, with no claim about natural error frequency or screen-reader speech.

```sh
node .product/evaluations/trigger-typing-v1/failure-feedback/run.mjs EXACT_SOURCE EXACT_REV OUTPUT.json
```
