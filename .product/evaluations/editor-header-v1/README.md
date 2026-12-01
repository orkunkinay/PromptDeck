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
