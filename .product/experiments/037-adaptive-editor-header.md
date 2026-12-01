# 037. Keep editor authoring and actions visible as header content grows

Status: accepted. The pane-based layout is in `d6c976b`.

## Decision and measured outcomes

The [fixed baseline](../evaluations/editor-header-v1/baseline-settled-scroll.json) passed 0/6 synthetic Chromium journeys and 11/19 aggregate checks. The [candidate](../evaluations/editor-header-v1/candidate-settled-scroll.json) passed 6/6 and 19/19. A staged title had no usable width at 375 px in the baseline and 335 px in the candidate. A real collision left the title, complete feedback and actions visible at 375, 640 and 1280 px. Actual title typing, keyboard traversal, field retention and unchanged saved data passed.

The [first candidate observation](../evaluations/editor-header-v1/candidate-before-scroll-settle.json) passed 5/6. In its narrow typing case, a late native End-key scroll moved the header above the viewport after the reveal. The [calibration](../evaluations/editor-header-v1/scroll-calibration.json) confirmed that the focused title and caret remained intact and that a vertical-only reveal after settling restored the header. Both revisions were remeasured after native scroll settled, using the original key sequence, reveal and acceptance thresholds. The original failure remains in the record. This product change leaves native End behavior intact.

[Independent review](../evaluations/editor-header-v1/independent-review.md) passed 25/25 native header checks and 23/23 supplemental audits. The unchanged recovery controls passed 3/3 and 9/9. [Integration verification](../evaluations/editor-header-v1/verification.json) includes 237 passing unit tests, eight optional IndexedDB skips, 12 passing Chromium smoke tests, the 24 first-Save journeys and seven guarded bulk-delete journeys. Independent and audited browser packages matched byte for byte. The baseline and candidate visuals confirm complete wrapped feedback and the primary action's placement. Wrapping uses more header height in some cases. Shorter viewports, human discoverability and user adoption were outside these synthetic checks. Exact token and dollar figures were unavailable.

New-draft focus remains a separate [observed opportunity](../evaluations/new-draft-focus-discovery-v1/). The next prepared cycle tests the [VS Code alias retrieval miss](../evaluations/cross-surface-retrieval-discovery-v1/). Its baseline and implementation are unstarted.

## Evidence and hypothesis

[Actual 035 discovery](../evaluations/editor-header-discovery-v1/) at `8b3da012eabe32f79240e96b98b1d88a4e7a1e87` records twelve synthetic header states at 1280/640/375px. Real collision feedback collapses title width to zero and produces 289/303px pane overflow at 1280/640. At 375 even an untouched staged draft has zero-width title and Save largely offscreen; native Tab focuses Save without revealing it. The title cannot be filled through the normal visible-field interaction. Clean 375 title width is 46.9px. Native collision at 375 required actual desktop entry followed by resize; that indirect path is not successful narrow first-time authoring.

Hypothesis: a header adapting to available pane width can preserve a usable title editor, complete actual feedback and visible keyboard/pointer actions without changing saved data or draft ownership. A wrapping arrangement is a candidate, not a required design. Keep current title typography, accessible names, copy and staged/saved controls. Do not hide feedback, shorten destructive labels, shrink title type, change AppShell column allocation, or bundle a larger redesign merely to satisfy geometry.

## Fixed objective criteria

The [six journeys](../evaluations/editor-header-v1/) cover clean saved, staged initial/native title editing, dirty saved, direct real collision, long-feedback width transitions and fresh sidebar/header keyboard traversal. Targets are 1280×900, 640×900 and 375×900. Each records actual boxes/hit tests, source artifacts, exact fields/selection, feedback, saved records and screenshots.

- Title usability: compute `Research notes` width using an isolated, invisible DOM mirror with the title's actual font family/size/weight/style/letter spacing. Require title **content** width at least `max(120 CSS px, measured fixture width + 4 CSS px caret allowance)`; separately record actual horizontal padding/borders and corresponding outer-width requirement. Retain current 30px/600 title type as a control. No arbitrary percentage/full-row layout requirement. A 30-character input may scroll internally, but must accept normal visible-field fill/type, preserve exact text and keep caret/focus through resize.
- After explicit **vertical-only** reveal, document, manager and editor pane have at most 1px horizontal overflow and no horizontal scroll correction. Every relevant action and complete status box fits the intersection of the main pane and viewport (0.5px rounding tolerance); actions have positive area, are enabled when expected and pass center hit-testing. Status text is exact, not ellipsized, hidden or internally clipped. No new failure may be concealed by changing copy.
- Keyboard: fresh traversal starts at the title without an earlier horizontal reveal or Tab attempt. Native Chromium Tab reaches Delete/Discard then Save, with visible and unobscured focus at each step. Sidebar Search→New is separately checked after vertically revealing that region. These are synthetic Chromium interactions, not OS-native-keyboard or full accessibility claims.
- Persistence/ownership: geometry, title edits and failed collision create no saved edits. Clean/dirty/staged identity and existing controls remain correct. Dirty fields are retained. The same collision draft/value/status survives 1280→375→640→1280 with exact focused title selection. A blocked direct narrow interaction is a failure; a labeled desktop→narrow supplement may collect geometry but cannot replace that outcome.

All six named journey contracts and every width must pass. Baseline/failures remain unchanged; discovery's invalid canvas text-width proxy is not reused. The mirror is observer-only DOM measurement, removed immediately; no product CSS/status/state is injected. Real collision feedback comes from an actual Save against another saved prompt's command.

## Challenge and selected trial

The zero-width title follows the available editor pane and feedback width. At 1280 px the pane occupies just over half the viewport, and a real error clips the actions inside that pane. Adjusting a viewport breakpoint alone would leave some wide-window failures. A permanent action row would avoid competition but take more vertical space in every state. Try pane-responsive wrapping with a useful title basis and bounded status text, keeping short states on one row when space allows. Keep the existing controls, tab order and names. Verify the added vertical space against the existing sticky recovery controls.

## Separate independent positive controls

Replay untouched 025 `focused-recovery.mjs` and 029 `controls.mjs` at their existing 1280/640/375 scenarios. Their fixed predicates, six fields, Changelog focus/selection, sticky recovery/action visibility, non-overlap and no-write recovery remain unchanged. Record their script hashes/results separately; do not fold them into the six-journey score or silently adapt away failures. Their fixtures are existing saved records, independent of new-stage lifecycle.

Independent review should challenge title editability, main-pane clipping despite viewport containment, fresh Tab traversal and focused-field retention during resize/recovery. Require focused tests, typecheck/build/package/browser smoke, 033 creation ownership and these existing positive controls before acceptance. No timing, screen-reader, satisfaction, adoption or frequency claim follows from geometry. Revert scoped header layout if rejected; no migration, dependency, backend or data rewrite is needed. Product management owns design, acceptance and the ledger.

## Fixed baseline

Exact accepted 036 `5d6245396c4fe697e62b84cc874c857b3ea243fb`: [six fixed journeys](../evaluations/editor-header-v1/baseline.json) score **0/6**, with preserved saved records/fields and exact focused title selection through resize. Native staged title entry at 375 is blocked; long collision feedback and initial narrow header fail the predeclared geometry/reachability criteria. One run completed without observer errors. Source/scenario/runner hashes and all predicates are retained; the original twelve-observation discovery remains separate and unchanged.
