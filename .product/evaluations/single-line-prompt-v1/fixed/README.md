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
