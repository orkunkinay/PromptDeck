# Headless palette accessibility discovery

Actual DOM and Chromium accessibility-tree observations at accepted source `80a55dfeeb10419593a7c02d243ef112c73339a6`. The exact tracked archive was built in a fresh owned temporary directory using its normal browser build. Exact resolved build path and artifact hashes are retained in [primary raw evidence](discovery.json). This is discovery, not a screen-reader evaluation or acceptance benchmark.

All browser launches explicitly set `headless: true`, use disposable local profiles and a synthetic loopback textarea, and grant an empty context permission list. No desktop application, visible browser, native editor, system keyboard/mouse event or global focus operation is used. The browser's page-local synthetic key events affect only its isolated target. No clipboard action is requested. The manager writes two synthetic records to the isolated profile. There are exactly three trial sequences: selection/insertion, no match, and one bounded unused-option measurement.

## Selected prompt and no-match feedback

The first trial types a shared command cue and records collapsed, expanded and changed-selection states. Chromium's focused textbox stays `Host prompt`, with its actual value and caret unchanged through expansion and ArrowDown. Visual selection changes from Common alpha note to Common beta note. DOM `aria-selected` and the listbox's AX active-descendant relation change from option0 to option1. The listbox itself is unfocused; the focused host textbox has no corresponding active-descendant or controls relation to that menu. [Full DOM and AX trees](discovery.json)

The main toggle button's accessible name stays `Toggle PromptDeck results` across all those states. The selected title is still exposed separately as StaticText, and expanded rows have specific accessible option names. No `aria-live`, status or alert element is found in the document or palette shadow root, and no live/status semantics are exposed in those AX snapshots. These observations do **not** establish which changes a particular screen reader announces. No screen reader, accessibility-compliance audit or human discovery task was run.

The direct Enter positive inserts exact `BETA-EXACT` between existing host text, producing `BEFORE\nBETA-EXACT\nAFTER`, retains host focus/caret17 and increments only beta's use to1. The second trial types a miss. `No matching prompt` is exposed as StaticText while the toggle's generic button name and focused host remain the same. No live/status semantics appear. Enter leaves the entire typed host value and saved library unchanged. The positive insertion and miss controls distinguish semantic feedback observations from a disconnected palette or failed interaction.

## Unused rows in the expanded menu

The third trial reuses the same two saved records and measures all five menu-option elements in one expanded state. The first two are named options with height50. The unused three have `hidden: true`, empty text and empty accessible names, but computed display `grid` and actual 418×23, 418×23 and 418×22 boxes. Chromium exposes all three as nonignored unnamed option nodes. [DOM dimensions and actual AX tree](empty-options.json)

Source `.pd-option{display:grid}` explains a plausible mechanism for overriding hidden presentation. The measured fact is the nonzero boxes and exposed AX options, independent of that interpretation. No center hit-test or direct blank-row activation was measured. The already captured collapsed AX state has no listbox or option nodes. The third profile had already closed when follow-up requests for a hit-test and `.pd-ask` geometry arrived, so no fourth launch was made. Primary direct-mode AX snapshots do contain Insert/Copy action buttons. `.pd-ask{display:flex}` is a source observation that warrants a separate future check; its hidden flag/computed bounds were not captured in this bounded discovery.

A focused next experiment could address unused rendered rows without changing retrieval, insertion or host-editor ownership. Feedback semantics are a distinct opportunity. Neither an implementation nor a hypothesis threshold is accepted by this discovery.

## Reproduction and closure

```sh
node .product/evaluations/palette-accessibility-discovery-v1/run.mjs DIST REVISION OUTPUT_JSON
node .product/evaluations/palette-accessibility-discovery-v1/empty-options.mjs DIST REVISION OUTPUT_JSON_FROM_FIRST_RUN EMPTY_OPTIONS_JSON
```

The first script captures two trials and exact fixture/state data. The second reuses that fixture for the single bounded third trial. Both use the production content script and Chrome Accessibility CDP snapshots in an explicit headless context. Raw includes actual browser version, full trees, exact saved records, host field state and primary build hashes. The provenance records the secondary runner hash. There were no observer errors or repairs. All profiles, Chromium processes and loopback servers closed and their disposable profile paths were removed in `finally`. Product source, user data, ledger and remote state were untouched.
