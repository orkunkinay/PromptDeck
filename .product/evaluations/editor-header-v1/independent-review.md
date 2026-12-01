# Independent editor header review

Decision — accept contingent on the corrected fixed suite passing the same frozen geometry and ownership criteria. The original fixed result remains 5/6, including its 375 px post-typing measurement failure. The independent header and recovery checks pass the candidate. The static calibration review below supports correcting when the observer measures native scrolling; it does not replace the required equivalent baseline/candidate rerun.

## Independent outcome

The frozen independent runner passed 9/25 on accepted036 revision `5d6245396c4fe697e62b84cc874c857b3ea243fb` and 25/25 on candidate `d6c976b4cb420ae41f56f3d30063369d859315f7`. Both are actual Chromium extension builds in fresh synthetic profiles. The independent fixture uses an unbroken 30-character owner title and 80-character valid command, actual rejected Save feedback, direct narrow editing, native Tab, reversed title selection and actual held collision response delivery. Initial focus after native Search→New is recorded as BODY; no automatic-title-focus requirement was added.

The baseline fails direct 375 staged title fill. The candidate accepts the same native fill, and its title remains usable through 1280→375→640→1280. The minimum measured title content width is 198.078125 px from a DOM mirror of Research notes plus 4 px caret allowance. Font size 30 px and weight 600 are retained. Each positive action and status box must fit both the pane and viewport and pass center hit tests. Complete feedback must have no horizontal or vertical text clipping. Saved records and all six dirty fields remain exact after the actual rejected collision Save.

A separate frozen raw audit passed 13/23 before and 23/23 after. It gates title positive area, pane×viewport bounds and center hit tests recorded by the main runner, plus all six exact 025 draft fields and remote-record equality. Every recorded candidate button is enabled in these settled states. No geometry correction changes horizontal scroll.

Untouched 025 focused recovery passes 3/3 and untouched 029 deleted-draft controls pass 9/9 before and after, including all existing 1280/640/375 cases. The raw six-field audit supplements 025's narrower existing predicate without changing the runner. The named recovery actions remain visible and keyboard-operable, focused Changelog selection survives, and recovery leaves saved records unchanged.

## Observation and instrumentation limits

The independent held-response probe forwards one actual collision Save to the existing repository and holds only that callback until a reversed title selection is established. Its preflight records the exact expected rejected response. Releasing it preserves focus, selection and saved records. This is an injected response-delivery boundary, separate from ordinary native rejected Save scenarios.

Candidate collision screenshots at 1280 and 375 were visually reviewed. Full feedback and primary actions are visible. The long synthetic W token wraps across lines at 375, and its error icon remains vertically centered alongside the wrapped text. The title input retains its existing internal horizontal text scrolling for a long title. Source review found no font shrinkage, status hiding, ellipsis or line clamping.

The fixed runner's staged 375 initial screenshot is visibly usable. Its typed screenshot instead shows lower body fields. The exact typed title and caret are retained, but the initial fixed measurement places the header above the viewport after its vertical reveal. Preserve that raw failure while investigating the observer's scroll-owner and settling behavior. The independent fill/selection path does not establish that every native typing path behaves the same.

These observations use 375×900,640×900 and1280×900 viewports. They do not establish short-height behavior, a complete Tab-order audit, OS keyboard behavior, screen-reader output, human discovery, satisfaction, adoption or frequency. No product source or user library was changed by independent review.

## Reproduction and provenance

The independent runner and raw audit were frozen before their baseline and candidate runs. Their bytes are retained in [independent](independent/), alongside separate baseline/candidate results, unchanged positive-control results and representative collision images.

- Independent runner SHA-256 `ad3c2c9204b1ce0e11f5cf540f9d79f20da522479b66095d9968a9bdf5b1a637`.
- Supplemental raw-audit SHA-256 `661dd51b81d9c6bbf39a73edec4852c61a95dfa2e776790614d4850ad7f97c16`.
- Untouched 025 runner SHA-256 `32595ccf11d6acd12af9f4b14edc076820dbd9ce8f4ef0846383c1b472ffd080`.
- Untouched 029 runner SHA-256 `9b07491ba6bd165856c034995447b3bdc5dbe23c66cb6e6499af32d215721207`.

Run from the repository with existing dependencies and an isolated built extension. Keep baseline and candidate output directories separate.

```sh
node .product/evaluations/editor-header-v1/independent/run.mjs DIST FULL_REVISION OUTPUT_DIRECTORY "$PWD"
node .product/evaluations/concurrent-editor-draft-v1/focused-recovery.mjs DIST FULL_REVISION OUTPUT_DIRECTORY/025-focused.png > OUTPUT_DIRECTORY/025-focused.json
node .product/evaluations/deleted-editor-draft-v1/controls.mjs DIST FULL_REVISION OUTPUT_DIRECTORY/029 > OUTPUT_DIRECTORY/029-controls.json
node .product/evaluations/editor-header-v1/independent/audit.mjs OUTPUT_DIRECTORY
```

## Static review of scroll calibration

The measured calibration at `/tmp/pd-o37-scroll-calibration.json` compares the explicit End-key path with natural continued typing after native fill, whose caret is already at the end. Its raw timeline records window/document/body and main-pane vertical offsets at zero while the manager offset changes after End and typing. The first vertical reveal returns the manager to 458 px, but pending native scrolling subsequently moves it again, eventually to 1149 px. Exact title text, focus and caret position 30 survive. After native scrolling settles, the same second vertical-only reveal returns the manager to 458 px, the header to y=0 and title to y=36. Natural continued typing without the redundant End remains at the revealed manager position through the observation window.

This is a static audit of another recorded actual-browser calibration, with no new native run by the independent reviewer. It supports settling native scrolling before applying the existing reveal and measurement, equivalently for baseline and candidate. Keep original runner/results, the failing image, exact interaction and calibration available. The corrected fixed comparison must retain the same scenarios, typography, minimum content width, complete status, pane/viewport bounds, hit tests, horizontal-overflow and ownership thresholds. The correction changes observation order and settling only. It establishes no broader End-key behavior or performance improvement.

The final product acceptance remains conditional until that corrected fixed comparison passes. Independent 25/25 header checks, 23/23 raw audits and unchanged 025/029 controls remain valid separate evidence.
