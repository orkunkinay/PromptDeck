# Keyboard focus after opening a new draft

In actual Chromium, Tab from Search focused New, and Enter opened a fresh stage. After the New button was enabled again, focus was on the document body at all three tested widths. Immediately typing `First` left the title at `New Prompt`. Sequential Tab reached the title after 12 presses at 1280 px and seven at both 640 and 375 px, starting from the settled activation. The route crossed the five synthetic seed prompt buttons and the visible workspace controls. The complete saved library stayed identical throughout.

The result reproduced on [the audited guarded-deletion build](baseline-036.json) and [the adaptive header candidate](header-candidate-037.json), including at widths where the title was already visible. Header reachability and the focus handoff are separate problems. A layout intervention can restore the title's space while the keyboard journey still needs a separate focus action. The number of Tab stops is specific to the seed library and these viewports. Pointer activation, blank libraries, delayed New replies and user-driven focus changes during the wait are open controls for a future experiment.

The probe uses actual browser key events and disposes its synthetic extension profile. It explicitly focuses Search to establish the common starting point. It does not measure human discoverability, time or frequency.

```sh
node .product/evaluations/new-draft-focus-discovery-v1/run.mjs DIST REVISION /tmp/new-focus.json
```
