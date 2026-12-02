# Native readonly insertion fixed v1

Frozen for experiment059 before baseline/candidate execution: six production-content synthetic scenarios,42 fixed predicates, explicit headless Chromium with owned loopback server/profile. Cases cover ready input becoming readonly, held textarea insertion becoming readonly, host beforeinput changing readonly without editing, writable textarea, re-enabled input, and host preventDefault veto. Alpha is exact BODY_alpha. Actual owner app input/focus/window/profile and OS clipboard are never accessed.

Readonly cases preserve exact value/caret/active host and untouched other field, with no native value setter, extension input event, outgoing usage or clipboard transfer. Beforeinput-toggle and veto may expose one host beforeinput but no native mutation. Ready/pending readonly must expose no insertion beforeinput. Writable/re-enabled positives insert exact body once, select its end and issue one usage request. Guard against false Inserted/Copied success text. The frozen200ms observation interval bounds side-effect absence and is not a performance sample or arbitrary future-time guarantee.

This lane uses normal production content bundle with mocked PROMPTS_LIST/SETTINGS_GET/runtime acknowledgements. Outgoing usage requests are observed, not persisted counters; independent actual MV3 evidence covers persistence. Initial list response is held only for pending case. Readonly state and host event toggle are actual DOM properties/events. Beforeinput, native prototype value setters, resulting input events and outgoing usage are independent observations. Positive controls reach those same setter/input observers.

Before loading content, all navigator.clipboard read/write routes are replaced with rejecting recorders and legacy execCommand copy/cut/paste is blocked and recorded. No guard delegates clipboard activity. Native setter wrapping delegates exact original implementation and only records BODY_alpha writes. The untouched original bundle is loaded from its archive. These test-only boundary changes, full messages/snapshots and content/runner/scenario hashes are retained in raw evidence.

```sh
node .product/evaluations/readonly-insertion-v1/run.mjs SOURCE REVISION OUTPUT.json
```

Syntax-only preparation passes; no product trial launched. Wait for named accepted O57 artifact. Finally closes browser context and loopback server and verifies owned profile deletion. Ask, explicit clipboard choice, opaque hosts, MV3 persistence and disabled/rich-editor behavior remain separate gates; this fixed scope does not infer their results or human frequency.

## First accepted baseline

Exact accepted`b5429fc2d64b3f5d121eac7e1270f9495e3ac1c9`, `/tmp/promptdeck-057-accepted-rkjrbJ`, matched content SHA256`afb4d0180b74028153fb587f825ce1e19ad1e1fc2515e69da7b5ef30ffa0fd18`: **2/6 cases,29/42 predicates**. First unchanged run, no retries/observer repairs. Ready input and pending textarea readonly change exact draft/caret, invoke target setter/input and send one usage each. Beforeinput host changes textarea readonly yet target setter/input and usage still follow. Writable/re-enabled controls pass all seven predicates, reaching the same actual setters/events. No runtime execution errors.

The frozen host-veto control reveals an evaluation scope issue: its target remains exact and emits zero input/usage, but existing fallback attempts three guarded clipboard routes (navigator.write, legacy copy, writeText). Its temporary anonymous fallback textarea setter records BODY_alpha. This fails frozen global setter/noClipboard predicates, but is not a demonstrated readonly regression or target-value mutation. The original 2/6 result stays unchanged. Preserve and compare this compatibility behavior separately rather than claim all six failures belong to readonly. Clipboard guards block every attempt before any OS operation. Improving this control requires separately versioned methodology, not retrospective predicate weakening.

Original complete raw/readable receipts retain all target IDs, clipboard attempts and snapshots. Context/server closed and owned profile removal verified. Only in-page synthetic events and isolated browser focus were used, no real-user devices/profile/focus or clipboard.
