# Pending browser insertion intent fixed v1

Frozen for experiment056 before baseline/candidate trials: five synthetic production-content cases,25 fixed predicates. Exact normally built `dist/content/index.js` runs in explicitly headless Chromium, owned loopback HTTP fixture and disposable persistent profile. Only in-page DOM synthetic events are used; no visible apps, OS keyboard/mouse/focus, terminal input or clipboard. Runtime messaging is mocked and initial PROMPTS_LIST response deliberately held; SETTINGS_GET returns fixed local settings. Alpha/Bravo fixtures have distinct exact bodies.

Cases hold Enter on Alpha, then (1) change to Bravo in another field without Enter, (2) change same-field command without Enter, (3) leave target/command unchanged. (4) Already-ready Alpha Enter is a positive control. (5) Dismiss pending Alpha, type Bravo in B, and deliberately Enter requests the latest action. Negatives must preserve exact text, active element and selection for both fields and emit zero insertion/usage. Positives must insert intended body exactly once with caret at its end and one corresponding usage request. Held response must be fully released.

Insertion is counted independently via host `beforeinput` events with BODY_ payloads, not inferred from usage. Usage evidence is solely outgoing `PROMPTS_RECORD_USAGE` at the mocked runtime boundary, not actual persisted browser counters. All messages and before/pending/after host snapshots are retained. After response release, observe a fixed200ms settling interval for every case; this bounds the test and does not claim arbitrary future-time absence. Initial hold is confirmed before action. No source instrumentation or shared-product edits are used.

```sh
node .product/evaluations/pending-insertion-intent-v1/run.mjs SOURCE REVISION OUTPUT.json
```

Runner/scenario/content hashes, exact browser version, full snapshots and boundary receipts are recorded. Browser context closes, server closes and owned profile removal is verified in finally. Syntax-only preparation check passes; no product trial before freeze. Wait for accepted O55 comparator. Fixed synthetic delayed transport does not establish frequency, natural latency or real-user behavior. Ask/protected-field and broader keyboard regressions remain in existing separate gates.
