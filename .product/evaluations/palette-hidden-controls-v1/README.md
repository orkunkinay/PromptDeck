# Palette hidden-control contract v1

Four fixed synthetic browser scenarios for [055](../../experiments/055-palette-hidden-controls.md), frozen before product implementation. The runner uses the actual packaged content script in an explicitly headless Chromium profile with a loopback textarea and empty context permission grants. It never creates a visible desktop window or uses native input devices. Baseline waits for the approved accepted 054 artifact.

```sh
node .product/evaluations/palette-hidden-controls-v1/run.mjs DIST REVISION OUTPUT_JSON
```

Each scenario resets an isolated saved library with two or five known prompts and chooses the actual stored direct/Ask mode. The host retains existing text around the trigger. Browser-page synthetic typing and key/pointer events remain local to that headless target. The fixture denies both navigator clipboard writes and copy/cut execCommand calls, records any attempt, and requires zero calls. No actual Copy action is selected.

The two-result case captures initial closed, collapsed, expanded, explicitly collapsed, second-selected and inserted states. Expanded must have exactly two named accessible options and two rendered/hit-testable real options. All unused option buttons must have hidden flags, zero boxes/client rects and no center hit. Collapse must remove options from layout and AX while preserving host focus. ArrowDown selects the exact beta option, then actual Enter inserts exact `BETA-EXACT`, preserves caret17 and increments only beta's use once. After insertion the palette root and every option/action disappear from AX. The full-five case is a positive control with all five real named options visible/hit-testable, no spare option and Escape preserving host focus.

Conditional Insert/Copy actions must be hidden with zero geometry, no hits and no AX buttons before action choice, including expanded direct mode. The Ask case captures that same initial state, sends the genuine first Enter and observes the actual pending action group. Both buttons must be visible/hit-testable and specifically named in AX, with unchanged host text and focus. Only Insert is chosen, producing exact `ALPHA-EXACT`, caret18 and one use; the closed root and accessible actions are then absent. Descendants may retain a local hidden flag after an ancestor closes; effective geometry/AX state is the outcome being tested.

The miss case verifies no option/action choice is exposed, Enter leaves host text/focus exact, Escape closes while retaining focus, and a fresh miss followed by Tab advances to the existing after-host button with unchanged typed text. Non-inserting cases preserve complete saved records. Named checks are conjunctive for each scenario; correctness cannot be replaced by an average of geometry checks.

Each snapshot records all five option and conditional-action DOM states, computed display, bounds, client-rect counts, center hit-tests inside the palette shadow root, host value/caret/focus, clipboard guard calls and the full Chromium AX tree. The runner also records exact library state, source/artifact/script/scenario hashes, explicit headless flag and browser version. Hidden status/live announcements are a separate question and are not changed or scored here. These synthetic observations do not establish screen-reader speech, human effort, user frequency or every host-editor behavior.

On any unexpected observer error, completed scenarios remain in the partial output. Preserve that first record before a paired observer correction. All pages, browser profiles and loopback servers close/remove in `finally`. No product source, permissions, user data, ledger, remote publication or OS clipboard changes belong to this evaluation.
