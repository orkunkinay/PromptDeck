# Single-line prompt compatibility fixed v1

Frozen before any baseline/candidate run for experiment070: five synthetic production-content cases,35 predicates. Text/search multiline direct requests must preserve exact typed command, caret/focus, zero native setter/input/usage and zero implicit clipboard calls. Feedback must be visibly in-palette, identify line incompatibility and offer Copy or a multiline field rather than copy failure. A subsequent trusted ordinary Tab must move to the next owned button without insertion, input, usage or clipboard. This is a host recovery behavior, not merely a message assertion.

Positive textarea inserts the same multiline body with normal native CRLF→LF normalization and exact resulting caret, one setter/input/usage and no clipboard. Single-line text inserts exact body/caret with one setter/input/usage. Deliberately clicking existing `Copy selected prompt` is separate: it preserves the draft/caret/focus, makes exactly one owned clipboard.write request, records one outgoing use and supplies the entire logical prompt. Plain payload uses established CRLF transport encoding; HTML payload includes both lines. No blanket byte-equality demand is placed on native textarea newline representation.

All clipboard read/write routes and legacy copy/cut/paste are owned guards installed before bundle. Ordinary cases reject every route. Only explicit-copy case enables a fileless in-memory ClipboardItem recorder that reads blobs locally and returns success, never invoking OS clipboard. Other routes still reject. Body is synthetic `First α\r\nSecond line\n`; source and exact logical/transport payloads are recorded. Runtime usage acknowledgements are mocked, so outgoing usage is not persisted counts. Known settings/ready cue precede browser-local trusted fill/Enter; Copy uses a browser-local button action, Tab trusted browser key. No real desktop/global input/focus/window/profile/navigation/data.

```sh
node .product/evaluations/single-line-prompt-v1/fixed/run.mjs SOURCE REVISION OUTPUT.json
```

Full first raw before/after/afterTab values, proposal/actual input, native setter requested/actual, selection, palette text/visibility, clipboard MIME payloads and outgoing messages are retained with exact runner/scenario/content hashes. Fixed200ms correctness settle bound, not latency/adoption evidence. Explicit headless Chromium/owned loopback/profile only; finally closes context/server and verifies profile removal. Syntax-only preparation passes. No run yet; wait for post-O69 exact comparator. Beforeinput veto, generic/rich HTML and opaque clipboard paths are independently scoped regression controls. Preserve first observer fault before any correction.

## Prelaunch source-based copy-control correction

Original freeze725ac94 remains in history; exact original runner is also preserved as `prelaunch-original.run.mjs.gz`. No product or observer trial ran before this correction. Original prose claiming Copy preserves command/caret was an oracle error. Existing `src/content/index.ts` Copy button passes askChoice clipboard without preserveCommand; accepted `insertOrCopy` explicitly clears replaceRange via direct insertion text="" after successful explicit copy. This behavior must remain compatible.

Corrected explicit-copy fixture starts`Prefix ;;alpha`. Expect full exact CRLF clipboard payload and one use as before, then exactly one setter/input clearing only the trigger, leaving`Prefix ` and caret7/focus host. Source action count is one clear event, not insertion of full multiline body. Other four scenarios, transport checks, blocking/feedback/native Tab criteria and total35 predicates stay unchanged. Initial no-trial freeze is preserved rather than represented as an observed baseline failure. Wait for named comparator before running corrected paired procedure.

## First baseline observer fault

Exact accepted`ae37079a92d48fe03ad9227efa232f6390169ea6`, `/tmp/promptdeck-069-final-accepted-X5xLoK`, verified content SHA256`4f9206730b6a47a03b91c6eb48795780dfcbd3c6fd0dd37a5b3a0537e89cea38`. First unchanged corrected runner completed four groups: text/search blocked cases each1/7 (only usage remains0), textarea/single-line positives each7/7. It then timed out30s finding visible Copy button. No fifth-group result or overall denominator is claimed. Full first raw/error and completed groups are preserved in baseline-observer-fault receipts.

The runner had chosen the existing Copy-button route but still supplied prefer-direct settings and never opened the Ask choice. Source renders visible choice controls only for pending Ask. The missing button is an observer workflow fault, separate from reproduced negative field effects. Fix requires separately frozen pre-candidate procedure selecting existing Ask mode only for explicit-copy case and Enter to reveal its choice, retaining exact clipboard/trigger-clear criteria. No blind rerun or product change included here. Context/server closed and owned profile removed despite fault; clipboard guards remained installed.

## Calibrated procedure v2 freeze

`run-v2.mjs` is separately frozen before any candidate. Only explicit-copy mode changes settings to existing Ask and delivers trusted Enter before clicking its visible Copy choice. No effect criteria, cases, expected clipboard transport, trigger clearing, observations or35-predicate count change. Other settings/actions remain byte-equivalent. Original run.mjs, failed raw and prelaunch-original gzip stay intact. Hash label identifies actual run-v2.mjs. Authorized exact baseline replay follows this freeze; future paired candidate must use the same v2 runner/scenario hashes.

```sh
node .product/evaluations/single-line-prompt-v1/fixed/run-v2.mjs SOURCE REVISION OUTPUT.json
```

## Calibrated first accepted baseline

Same exact accepted`ae37079a92d48fe03ad9227efa232f6390169ea6`, archive`/tmp/promptdeck-069-final-accepted-X5xLoK`, content SHA256`4f9206730b6a47a03b91c6eb48795780dfcbd3c6fd0dd37a5b3a0537e89cea38`: v2 **3/5 groups,23/35 predicates**. First authorized calibrated replay after freeze5de18de, no further repair/retry. Text/search block cases each1/7 (only zero-usage true); textarea LF-normalized insertion, single-line insertion and actual Ask→Copy all7/7. Copy records full exact CRLF plain payload plus both HTML lines, one use and one trigger-clear input/setter, leaving exact`Prefix ` caret7/focus host.

Original failed four-group/raw timeout stays intact, not counted as this complete result. Legacy raw `observations.deniedClipboardAttempts` counts all owned boundary calls; in the explicit-copy case its1 is **successful owned-write**, not a denied attempt. Actual `after.clipboardCalls[].api`, payload and clipboard predicate disambiguate this; no OS clipboard route was invoked. Negative calls are rejected. This label limitation is retained transparently rather than rewriting raw. All effects/criteria use exact API receipts. Full calibrated first raw/readable provenance preserved; context/server closed and owned profile removed, no desktop/global input/clipboard access.

## First candidate and feedback matcher limitation

Exact`324804737d93d268f068f76eb2332602643cd561`, `/tmp/promptdeck-070-candidate-cOAIfR`, verified content SHA256`42fe059cdb29194b5289b1016aca50d13cd2ac38494956039958f475f49fb6a8`: unchanged v2 **3/5 groups,33/35 predicates**, baseline3/5,23/35. First run, runner/scenario hashes identical, no observer change/retry. Both text/search blocked effects now pass: exact draft/caret/focus, zero setter/input/usage/clipboard, and following native Tab focuses next without effects. All textarea/single-line/explicit-copy controls remain7/7.

Two failed predicates are feedback matcher limitations, not concealed product passes: actual visible text is `Use a multiline editor` and `Cmd+Enter copy · Tab next`. `paletteVisible` is true and Copy clause matches. Frozen regex`multi.line` requires a character between multi and line, so fails the ordinary joined word`multiline`. This conflicts with the prose intent to accept actionable multiline guidance. Original3/5,33/35 remains immutable; no success is retroactively claimed or criteria rewritten here. Independent semantic review or separately versioned paired evaluation is needed before resolving the matcher issue. Exact first raw/readable receipts preserve wording and flags. Context/server closed and owned profile removed; no actual OS clipboard, desktop or navigation.

## Separately executable v3 feedback calibration

Before revised build, freeze`run-v3.mjs`: sole predicate change accepts joined`multiline` via`multi.?line` alongside prior patterns. No action, effect, status, visibility, Copy-clause, failure exclusion or total35 count changes. Runner provenance label changes to its actual filename. V2 source and all raw2/firstcandidate outcomes remain unchanged. This repairs a prose/oracle inconsistency, not a product feature or retrospective v2 score.

`calibrate-feedback.mjs` statically evaluates the exact captured v2 blocked snapshots and verifies old predicate reproduces each raw result. Accepted baseline stays false/false because it shows copy failure; first candidate's two visible`Use a multiline editor` messages change from false to true under corrected phrase matching. `feedback-calibration.json` records captured-file hashes/revisions/original scores and old/new predicate values; no raw score is relabeled. Positive examples confirm previous spellings stay recognized. No browser or product subprocess is launched for this calibration. Revised exact build must receive one live v3 run when supplied.

```sh
node .product/evaluations/single-line-prompt-v1/fixed/calibrate-feedback.mjs
node .product/evaluations/single-line-prompt-v1/fixed/run-v3.mjs SOURCE REVISION OUTPUT.json
```

## Revised candidate, frozen v3

Exact`cf90da1307591e2697a6ff91502af521bb0525a6`, `/tmp/promptdeck-070-final-haAsmf`, verified content SHA256`237c8b4b8a6eb581a74065414472f47b3364bcac60814eade95c53567cdb8b05`: frozen calibrated v3 **5/5 groups,35/35 predicates**. One requested live v3 run, no further change/retry. Compare accepted v2 baseline3/5,23/35 with static paired feedback calibration confirming baseline remains unchanged; first v2 candidate3/5,33/35 and original copy-observer fault remain visible/unrelabeled.

Text/search block exact draft/caret/focus and zero setter/input/usage/implicit clipboard, show actionable visible multiline guidance, and let subsequent native Tab focus next without effects. Textarea normal LF, compatible single-line and separate Ask→Copy full CRLF/HTML/one-use/trigger-clear controls pass. Full final raw/readable traces record exact runner/scenario/content hashes. Legacy deniedClipboardAttempts label still denotes successful owned-write in Copy case, not OS transfer. Context/server closed and owned profile removed. No actual clipboard, navigation, global input or desktop activity. This is the fixed synthetic scope, not actual-user adoption evidence.
