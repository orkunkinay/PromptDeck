# Editor header v1

Six fixed synthetic actual-manager journeys. Preparation only; no baseline/native launch is claimed here. Exact 036 baseline and browser slot require separate coordination. [Prior discovery](../editor-header-discovery-v1/) remains unchanged.

```sh
node .product/evaluations/editor-header-v1/run.mjs /absolute/isolated/dist FULL_REVISION /tmp/editor-header.json /tmp/editor-header-screenshots
```

The runner uses a disposable extension profile and real New/edit/Save collision paths. No status or product styles are injected. A temporary invisible DOM mirror measures `Research notes` in actual title typography, then is removed; `max(120, measured text + 4)` is the fixed usable content-width threshold. Padding/borders and 30px/600 typography controls are recorded separately. This replaces the invalid canvas shorthand proxy in earlier discovery without rewriting that evidence. Internal single-line input scrolling is allowed; pane/document horizontal overflow is not.

Reveal uses vertical scroll only and records horizontal offsets. Action visibility is checked against both main pane and viewport, plus center hit-test; browser viewport containment alone can hide pane clipping. Complete status text and its own clipping are checked. Fresh keyboard scenarios start from reset state, separately reveal sidebar/header vertically, and record native Tab from Search→New and title→Delete/Discard→Save without first scrolling horizontally to a button.

Direct narrow authoring must work. If a zero-width title blocks visible-field input, the case records failure; a desktop-prepared collision resized to that width is only a labeled geometry supplement. Focused collision transitions retain exact value/identity/selection through1280→375→640→1280. No attempted failed Save may alter actual saved fixture records. All screenshots/results are synthetic correctness observations, not usability satisfaction, performance, OS-keyboard or accessibility-compliance evidence.

Separate untouched positive controls, recorded under their own scores:

```sh
node .product/evaluations/concurrent-editor-draft-v1/focused-recovery.mjs DIST FULL_REVISION /tmp/header-025.json
node .product/evaluations/deleted-editor-draft-v1/controls.mjs DIST FULL_REVISION /tmp/header-029-screenshot
```

The latter prints raw JSON to stdout. Its existing nine cases include three focus/geometry widths; none are removed or rescored for this experiment. Script hashes are frozen in `controls.json`. Keep every original baseline/candidate/error. Product management owns final acceptance and the ledger; independent review must challenge focused recovery and clipping beyond these observations.

## Frozen 036 baseline

[Raw baseline](baseline.json), exact accepted 036 `5d6245396c4fe697e62b84cc874c857b3ea243fb`, `/tmp/promptdeck-036-final-H9FZlC/dist`: **0/6 journeys**. The six journeys retain individual geometry/interaction predicates; failing a journey does not mean every substep fails. Saved fixtures remain exact throughout; dirty fields and focused title value/selection survive measurement/resize. Layout and visible native entry/reachability fail independently of those state controls.

The DOM-mirror-based minimum is recorded per state using the actual 30px/600 title type. At 375, clean title width is insufficient and staged title has zero content width. Direct narrow collision entry therefore fails; its desktop-prepared→375 measurement is explicitly supplemental. Long status collapses the title and clips/overflows actions at other widths as well. Fresh keyboard traversal is observed separately, without a preceding horizontal scroll correction.

One disposable profile completed all six journeys without a driver error or retry, then closed and was removed. Native screenshots remain in `/tmp/pd-o37-fixed-baseline-screenshots`; exact boxes, source artifacts, every check, vertical-only reveal and threshold measurements are in raw. No product edits, status/CSS injection, real user data or clipboard were involved. Original discovery is unchanged. Untouched 025/029 positive controls remain separate from this score and must accompany candidate acceptance.

## Native End scroll calibration and separate observer revision

[Original complete candidate](candidate-before-scroll-settle.json), exact `d6c976b4cb420ae41f56f3d30063369d859315f7`, scores 5/6. Initial geometry, direct native entry, exact 30-character value/caret and every other journey pass. Its sole failure occurs after the driver's explicit End key: pending native manager scrolling continues after the first vertical reveal and moves the header above the viewport. No horizontal overflow or stored-data loss accompanies that condition.

[Focused native calibration](scroll-calibration.json) distinguishes End from natural end-caret typing. With End, manager scrollTop moves458→494 after typing and1149 after the first reveal/50ms; root/window/pane stay0. After250ms it is stable, and the identical second vertical-only reveal restores manager458/header0/title36 and caret30. Natural caret typing of the same30 characters stays manager458/header0 through250ms and passes first geometry. [Portable focused probe](scroll-calibration.mjs) retains this actual callback-free UI experiment; no product/status/style was changed.

The original frozen `run.mjs`, scenarios, thresholds and all predicates remain unchanged. Separate `run-settled-scroll.mjs` preserves even the End key, but waits before its post-type geometry for native scroll quiescence: at least150ms elapsed and100ms of unchanged window/document/body/manager/pane offsets, bounded at1500ms. It then performs the same vertical-only reveal and every original check. These are observer settling bounds, not product latency targets. Product management reviewed the calibration and authorized paired exact baseline/candidate replay. Earlier raw evidence is preserved, not retrospectively relabeled as a pass.

## Final exact replay and visual checks

[Settled-observer baseline](baseline-settled-scroll.json), exact036 `5d6245396c4fe697e62b84cc874c857b3ea243fb`: **0/6, 11/19 aggregate assertions**. [Settled-observer candidate](candidate-settled-scroll.json), exact `d6c976b4cb420ae41f56f3d30063369d859315f7`: **6/6, 19/19**. Both use the same separate observer revision, unchanged scenarios and all original predicates. Concurrent disposable profiles were authorized solely for these correctness replays; no speed comparison is made. Both profiles closed and were removed.

Native title entry/caret and all three widths now pass, including direct375 collision. The candidate wraps the header/actions according to available width and permits status text to wrap anywhere. Source diff preserves title typography, copy, state and event handlers; no line-clamp, vertical size cap or hidden feedback overflow was added. Representative [375 staged](candidate-375-staged.png) and [375 actual collision](candidate-375-collision.png) retain visible title/actions/feedback. Exact raw geometry and other screenshots remain referenced from results.

Untouched025/029 baseline positives and candidate checks were independently run, **3/3** and **9/9** respectively; independent native header holdouts also passed25/25. These are separate evidence, not included in this six-journey score. Independent source/visual review covers status vertical clipping beyond the fixed runner's horizontal clipping predicate. Acceptance is owned by product management; no real-user, performance or complete accessibility claim follows. Calibration provenance is preserved separately, and no product edits were made during evaluation.
