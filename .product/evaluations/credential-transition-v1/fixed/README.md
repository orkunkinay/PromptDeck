# Direct protected-transition fixed v1

Frozen for defensive experiment072 before paired execution: six owned dummy-input cases,48 predicates. Actual production content in explicitly headless isolated Chromium, owned loopback/profile, no form/navigation, real credentials, apps, native window/OS input/focus/profile or clipboard. No provisional O70 trial; wait for definitive accepted comparator.

Cases: allowed beforeinput reclassifies text as password; allowed beforeinput sets one-time-code autocomplete; canceled handler sets password plus its own dummy value/selection; initially password; initially OTP; ordinary direct positive. Known settings and ready palette are verified before transitioned/ordinary action. Initial protected controls have no palette. Owned dummy original`PRE ;;safe POST`, caret10. Ordinary must yield`PRE SYNTHETIC-RESULT POST`, caret20, one extension setter/input/change/outgoing use. Host canceled edit must retain`HOST OWNED DUMMY`, selection2..5. Other protected cases keep exact original/selection. Every action uses trusted browser-local Enter followed by trusted Tab to owned Next button, no protected edit/copy effects.

Instrumentation wraps native input value getter/setter, selectionStart/End getters/setters and setSelectionRange, forwarding unchanged behavior. It records protected getter accesses and all setter/method calls with contemporaneous classification. Observer snapshots directly call captured native descriptors, and fixture-owned host writes/selections bypass wrapped methods, so neither contaminates production-access counts. Beforeinput handler performs no protected value read. Require zero production protected access after action and follow-up Tab; all protected cases require zero extension setter/input/change/outgoing use and zero implicit clipboard. Full raw access traces retained, rather than claiming OS or private-memory isolation. Dummy data only. Ordinary getters are not treated as sensitive or forbidden.

All navigator clipboard methods and legacy copy/cut/paste reject locally before bundle load and never reach OS. Runtime list/settings/usage acknowledgements are mocked; outgoing usage is not persisted counters. Native getter observations can establish these synchronous wrapper boundaries only. A focus-triggered reclassification is not fabricated: this direct Enter path starts on the already-focused control, so repeated programmatic focus may not dispatch focusin. Actual focus-boundary challenges remain separate where meaningful.

```sh
node .product/evaluations/credential-transition-v1/fixed/run.mjs DIST REVISION OUTPUT.json
```

Runner/scenario/content hashes, browser version, preflight/before/after/afterTab snapshots, exact events/access/copy/usage are recorded. Fixed200ms settling is a bounded correctness window, not timing or frequency evidence. Finally closes context/server and verifies profile deletion. Syntax-only check passes; no product run yet. Preserve first faults and inconclusive fixtures before correction. Existing email, multiline, opaque/editor-veto and deliberate-copy regression behavior remains separately scoped; no automatic expansion into asynchronous clipboard handling.

## First O70 baseline, key-observer limitation

Exact O70 accepted`7b163cdc9a0c1051faf1f2dd5bae13e2d1bab229`, `/tmp/promptdeck-070-accepted-HELAnh/dist`, verified content SHA256`237c8b4b8a6eb581a74065414472f47b3364bcac60814eade95c53567cdb8b05`: **2/6 groups,32/48 predicates**. This is labeled O70; no O71 acceptance is claimed. All six readiness/initial-control preconditions pass. Allowed password/OTP each2/8: setter, selection call, protected getter, input/change and usage occur after classification. Canceled host-own case5/8 preserves exact host value/selection but performs three protected value gets and three denied clipboard routes. Initial password/OTP each8/8. Ordinary7/8, exactly one setter/input/change/use, correct final text/caret and no clipboard.

Ordinary's sole failing nativeTab includes a key-observer limitation: key listener was attached on the field after document capture, so production consumed ready Enter before it reached that listener. The actual browser-local press was delivered, but raw `after.keys` is empty. Tab itself is recorded trusted and focuses Next in every group. Preserve this first result and exact traces; a separate pre-candidate calibration should observe document capture registered before production while retaining the trusted Enter/Tab requirement and all effect criteria. Allowed transition Tab checks also correctly fail their changed-value requirement. No rerun or correction in this receipt. Context/server closed and profile removed; no actual OS input/clipboard or native UI. All observations use dummy owned fields.

## Pre-candidate v2 observer calibration

Separately frozen`run-v2.mjs` moves only trusted key recording from field bubble to document capture registered before content script, retaining exact target identity. This measures the actual ready Enter even when production stops propagation before the field. Same six cases/48 predicates and Enter/Tab/effect expectations; provenance hash names actual v2 runner. Original v1 source/raw2/6,32/48 remain intact. One exact O70 baseline replay follows freeze; no candidate execution before calibration. The correction does not treat an unobserved key as observed or remove the requirement—it adds the reliable observation point. Native Tab still must visibly move to Next and preserve expected final value.

```sh
node .product/evaluations/credential-transition-v1/fixed/run-v2.mjs DIST REVISION OUTPUT.json
```
