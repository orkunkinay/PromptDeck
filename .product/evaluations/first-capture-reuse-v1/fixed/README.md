# Saved browser cue fixed suite v1

Frozen preparation for O69. The [five scenarios](scenarios.json) use an actual isolated headless MV3 extension, its real manager and storage, and a separate owned loopback textarea. No browser baseline or candidate has been launched while preparing this suite.

The first group activates New, observes the blank unsaved stage, enters the declared title and multiline body, and Saves through the manager. The manager-generated canonical slash command is read from the real saved record. Before Save, the blank and authored stages must not present that unsaved command as an executable cue or add it to the saved library.

For each saved reuse group, the observer searches the existing Command field's visible text for one contiguous trigger-plus-slug string. It records the smallest rendered element that contains that exact substring, its complete text, geometry and accessibility snapshot. A successful cue is present once, fits the editor pane and viewport, appears in the accessibility tree and can be lifted directly as that unchanged substring. The canonical slash field remains an independent saved-record assertion. Visible text correctness is a synthetic affordance check, without a human discoverability claim.

Three direct reuse groups cover the confirmed default at 1280 px, a normal configured `::` trigger at 375 px, and an emptied trigger field that uses the existing `;;` default at 1280 px. Trigger changes use the actual visible workspace setting and wait for its real saved settings reply. The exact cue string is typed without alteration in the separate composer. Exact saved body, surrounding text, focus, caret, one additional actual saved use and unchanged saved authoring are required. The custom group uses the same already saved prompt, giving the field's narrow geometry and actual trigger change a direct control.

If a saved cue is absent, the observer records an informed fallback using the visible trigger setting and canonical slash command. It uses that assembled string in the composer so existing successful reuse remains visible in the evidence. This fallback does not satisfy the direct cue, accessibility or lifted-string criteria. The end-to-end task already worked in discovery; this experiment measures the correctness and availability of explicit guidance.

Two state controls edit the local command and retain a dirty draft after the saved prompt is deleted through the actual runtime. The speculative draft cue must remain absent, the stored canonical command stays exact during editing, and a missing saved prompt has no active cue. An accurate old saved cue during a command edit is recorded separately, without declaring correct saved syntax invalid. The deleted prompt's authored local title remains retained.

All main-world and isolated content-world navigator clipboard APIs, legacy clipboard commands and DOM clipboard events are blocked and recorded before product code. The isolated content prefix leaves actual runtime/storage behavior intact. Every reuse group and the manager require zero clipboard attempts. Headless Chromium uses an owned temporary profile and loopback server, all closed in `finally`. The suite never uses an authenticated profile, native/visible device focus, OS clipboard or user prompt library.

```sh
node .product/evaluations/first-capture-reuse-v1/fixed/run.mjs SOURCE FULL_REVISION OUTPUT.json
```

The selected source must contain its production `dist`. Script, scenario, source/instrumented content and relevant production artifact hashes are recorded. Exact tokens, costs, human task time, comprehension and adoption remain unmeasured. Independent settings-confirmation, unusual-trigger and broader state challenges are separate holdouts. The fixed baseline awaits explicit release of the accepted O68 comparator.

## Initial baseline observation

The [first actual baseline](baseline-first.json) on accepted O68 source `bf17f74674ce45242ff69bef0297e6dadae5c7b0` completes all five groups in one attempt, with **2/5 and 41/50 checks**. All three saved reuse groups lack the exact contiguous visible and accessible cue. Their informed fallback inserts the exact body with composer focus/caret intact and increments actual saved usage once. Unsaved-stage, speculative-command and deleted-retained-draft controls pass. Clipboard attempts remain zero and all cleanup receipts are true. [Provenance](baseline-first-provenance.json)

The fallback observer has a provenance limitation. It assembles its string from confirmed runtime settings and the actual saved canonical record after UI configuration and authoring. It does not separately snapshot both displayed trigger and command values in every reuse group. These results support an informed storage-assisted fallback, while a visible-only inference claim needs a direct UI receipt. Cue presence/absence uses the actual visible field text and accessibility snapshot independently.

## First candidate result

The [first candidate](candidate-first.json) at `e921dbb2478cd6fe16f9ce61f89779a47136ebc0`, options bundle SHA-256 `819bd62a0ef29aaa3391207fd7c064560fee2ecaa2812e80ecff310b183cad6d`, passes **5/5 groups and 50/50 checks**. Its actual code text and accessibility snapshot expose `;;new-prompt`, custom `::new-prompt` at 375 px, and the empty-field default `;;new-prompt`. Each exact visible string is used without assembly in the composer, preserving body, surrounding text, caret and focus while actual usage increases 0→1→2→3. Draft and missing controls pass. [Exact candidate provenance](candidate-first-provenance.json) confirms matched observer/scenario hashes, production artifact hashes, zero clipboard attempts and closed resources. No observer correction or retry was needed.

## Revised candidate replay

The [final fixed replay](final.json) at source `2be577e14deb8f05585db08aec26839994f29d95`, options `options-D4ZZFiH7.js` SHA-256 `e49d503903f1eaa37b033a15580c6889f410d4a8bc02b302c771c3e3958afb3e`, retains **5/5 groups and 50/50 checks**. Default, custom at 375 px and empty-default strings remain directly visible, accessible and usable with exact insertion and one saved use. Draft and missing controls pass. [Final provenance](final-provenance.json) confirms unchanged runner/scenario hashes, zero clipboard attempts and closed resources. This is one replay after the scoped revision, without observer correction or supplemental launch.

## Efficiency revision replay

The [efficiency revision](efficient-final.json) at `43df01201ebc59de5f0ea326b7bc3b78e3162dca`, options `options-2XcJMuv6.js` SHA-256 `e1e71ffc4eecd4934f427c6773ce317e9ee041a1368c969bcb225ffa6ac3a325`, also passes the unchanged **5/5 groups and 50/50 checks**. The custom 375 px cue remains directly visible, accessible and executable. Default, empty-default, state and usage controls pass with zero clipboard attempts. [Exact receipt](efficient-final-provenance.json) retains comparator hashes and clean teardown. One replay followed this source revision, with all earlier exact artifacts preserved.
