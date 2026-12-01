# Editor header discovery v1

Synthetic actual Chromium manager observations at audited 035 revision `8b3da012eabe32f79240e96b98b1d88a4e7a1e87`, `/tmp/promptdeck-035-integrated-o9DoTm/dist`, Chromium `149.0.7827.55`. No product change or acceptance decision. [Complete raw discovery](discovery.json) records boxes, screenshots, status text, hit tests, native Tab observations, saved records and exact artifact hashes. [375 staged](375-staged.png) and [1280 settled real collision](1280-collision.png) are retained representative screenshots; other original screenshot paths remain in raw provenance.

| Width | Clean title px | Dirty title px | Staged title px | Collision title px | Collision pane overflow px |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1280 | 313.53 | 245.28 | 164.48 | 0 | 289 |
| 640 | 311.94 | 243.69 | 162.89 | 0 | 303 |
| 375 | 46.94 | 0 | 0 | 0 | 568 |

The layout problem is observed, not inferred solely from source. At 375px the untouched staged editor has no visible title and places Save at x370.7–457.1, mostly outside the viewport. Standard native-field fill refuses that zero-width title. At 375 dirty saved state, Save is only slightly clipped (1.3px) and remains center-hit-testable; do not confuse that with the substantially offscreen staged/collision controls. At 1280 collision, actions are within the browser viewport but clipped by the central main pane; their center hit tests fail. The staged editor has no version rail, but the desktop grid still reserves the third column, visible as empty space in the screenshot. At 640 collision, actions and part of status begin offscreen. The fixed action group competes with the shrinking title column inside a desktop center pane that is only 52% of the viewport.

Controls are initially visible and hit-testable in clean/dirty/staged states at 1280/640, and clean state at 375. Native Tab reveals 1280/640 collision controls by horizontally scrolling the pane 289/303px. At 375 staged, Tab focuses Save but does not bring it into view. This establishes a geometry/reachability problem; it does not claim that every control is always unreachable. Saved fixture IDs and their original one-version bodies remain intact in every observation. Long feedback comes from a genuine rejected command-collision Save using a valid 30-character owner title, not injected status text.

Eleven states were entered directly at their target widths. The twelfth, **375 collision**, uses actual 1280 New/edit/collision followed by resizing to 375, because the zero-width staged title prevents entering it at 375. That indirect setup is explicit in raw data and portable replay. Do not present it as successful 375 first-time authoring.

```sh
node .product/evaluations/editor-header-discovery-v1/run.mjs /absolute/isolated/dist FULL_REVISION /tmp/header-discovery.json /tmp/header-screenshots
```

The portable runner parameterizes the actual probe, preserves four states at each of three widths, scopes collision readiness to the visible main header, honors the existing 30-character title limit and uses the documented resize branch for the final state. Syntax checked while preserving evidence; no browser rerun was made merely to reformat/parameterize the probe. Profiles close in `finally`; screenshots/output remain in the specified temporary location. No clipboard or user library is used.

[Observer history](observer-errors.json) preserves first setup failure (fixture exceeded title cap), second hidden duplicate Sidebar status match (seven completed observations, [raw checkpoint](initial-partial-observation.json)), and the actual 375 zero-width fill block after eleven. All four disposable profiles closed and were removed, including the one-case resize supplement. No repository/product edits occurred during observation. Original probe SHA-256 values are retained in the error record.

Bounds and caveats: keyboard samples start by explicitly focusing title and then sending Chromium Tab, not OS-native keys or a full Tab-order audit. Canvas text-width values in the first eleven records fell back to a 10px font and are **not used** to judge rendered fit; rectangles, screenshots and zero-width results remain valid. The one-case supplement and portable runner construct the font from explicit computed size/family/weight. The merged raw retains original values and adds pane/viewport intersection diagnostics, because viewport bounds alone do not prove visibility through pane clipping. There is no timing, CPU/memory, human satisfaction, accessibility-compliance, adoption or frequency claim.

Possible next experiments, not accepted solutions: allow header/actions to wrap according to available pane width and give long feedback a wrapping line; or use a full-width title row followed by actions/status, accepting added vertical height. A viewport-only breakpoint can miss the 1280px center-pane condition. Do not hide status or shorten destructive labels simply to fit. Independent candidate guards should replay unchanged 025 focused recovery and 029 viewport/focus controls at 1280/640/375, preserving six fields, focused Changelog selection, unobscured sticky recovery actions and no writes, plus title caret preservation while real long status arrives. Product management owns prioritization and the next preregistered hypothesis.
