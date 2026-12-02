# Structural locked-wrapper holdout

Frozen before either comparison. This synthetic supplement tests authority over a nonempty `contenteditable=false` wrapper whose only child is explicitly re-enabled. Existing text-only checks can miss deletion of the wrapper itself. No product or primary-suite changes.

The negative prepares `PRE ;;or` + `<span contenteditable="false"><span contenteditable="true">ch</span></span>` + `id|POST`, with the root active and caret after `id`. Recognition uses a labeled synthetic `InputEvent`; Enter is delivered through the owned headless page. The host prevents its own Enter default. Success requires exact wrapper and child identity/markup/text/connectivity, exact whole-host state and selection, ordinary host Enter delivery, no proposal/input, no clipboard and no persisted usage. The positive separately inserts within a re-enabled child, retaining its false ancestor and locked marker, and requires exact body/caret, input receipts and one real persisted usage increment.

The runner reuses the independent v2 actual MV3 manager/background/content setup and prompt fixture, with fresh owned local pages, real stored settings/usage, explicit headless Chromium and a temporary profile. Main and isolated-world clipboard APIs and copy/cut/paste commands are denied, preflighted and reset before the journey. No native windows, existing profiles, OS input/focus or actual clipboard. Browser launch timeout 30 seconds, overall watchdog 120 seconds per invocation. Runs are sequential, two cases per exact package, once each. Retain first faults; do not change criteria after launch. This measures a seeded structural boundary, not natural user prevalence or support for a real editor framework.

```sh
node .product/evaluations/editable-island-v1/structural/run.mjs /tmp/promptdeck-065-accepted-6P5dt2 72dcbbd bddd0e78e3a8bf5865853cb180a6b39850e2959ec17504f3e987d3b0e6eb4509 .product/evaluations/editable-island-v1/structural/baseline-first.json
node .product/evaluations/editable-island-v1/structural/run.mjs /tmp/promptdeck-067-candidate-8iljqw b07c2422491d34c544cb07a368c449ad5fad0413 f952fd3adea73b706a9e1f6a905cb9b9f56a9deba869a2715e36766ef88030ae .product/evaluations/editable-island-v1/structural/candidate-first.json
```

`source` paths refer only to synthetic owned archives. Source revision labels are caller provenance; exact production content bytes are verified before browser launch. Run hashes, fixture/scenario hashes, browser version and raw states are retained. No CPU, timing, accessibility, satisfaction or broader compatibility claim.
