# Pending browser insertion intent fixed v1

Frozen for experiment056 before baseline/candidate trials: five synthetic production-content cases,25 fixed predicates. Exact normally built `dist/content/index.js` runs in explicitly headless Chromium, owned loopback HTTP fixture and disposable persistent profile. Only in-page DOM synthetic events are used; no visible apps, OS keyboard/mouse/focus, terminal input or clipboard. Runtime messaging is mocked and initial PROMPTS_LIST response deliberately held; SETTINGS_GET returns fixed local settings. Alpha/Bravo fixtures have distinct exact bodies.

Cases hold Enter on Alpha, then (1) change to Bravo in another field without Enter, (2) change same-field command without Enter, (3) leave target/command unchanged. (4) Already-ready Alpha Enter is a positive control. (5) Dismiss pending Alpha, type Bravo in B, and deliberately Enter requests the latest action. Negatives must preserve exact text, active element and selection for both fields and emit zero insertion/usage. Positives must insert intended body exactly once with caret at its end and one corresponding usage request. Held response must be fully released.

Insertion is counted independently via host `beforeinput` events with BODY_ payloads, not inferred from usage. Usage evidence is solely outgoing `PROMPTS_RECORD_USAGE` at the mocked runtime boundary, not actual persisted browser counters. All messages and before/pending/after host snapshots are retained. After response release, observe a fixed200ms settling interval for every case; this bounds the test and does not claim arbitrary future-time absence. Initial hold is confirmed before action. No source instrumentation or shared-product edits are used.

```sh
node .product/evaluations/pending-insertion-intent-v1/run.mjs SOURCE REVISION OUTPUT.json
```

Runner/scenario/content hashes, exact browser version, full snapshots and boundary receipts are recorded. Browser context closes, server closes and owned profile removal is verified in finally. Syntax-only preparation check passes; no product trial before freeze. Wait for accepted O55 comparator. Fixed synthetic delayed transport does not establish frequency, natural latency or real-user behavior. Ask/protected-field and broader keyboard regressions remain in existing separate gates.

## First accepted baseline

Exact accepted source`5fd4390cd56f5e4190f8f1eadf917967d8ee843c`, `/tmp/promptdeck-055-accepted-sgmXpo`, verified content SHA256`f4b5d9d6f136d46891b0154cf2f2eb219e68d49d90c6105252a3e71a53ee8ffc`: **2/5 cases,16/25 predicates**. First unchanged run, no retries or observer repairs. Cross-field and same-field changed negatives replace the current Bravo draft with BODY_bravo despite no second Enter, each emitting one insertion event and one outgoing Bravo usage request. Unchanged pending and already-ready Alpha controls pass all checks, independently confirming the host insertion observer.

Dismiss-latest is a demonstrated duplicate, not merely a missing result: before release A contains`;;alpha` and B contains`;;bravo`, both carets7, activeB, zero insertion/usage. After release A stays exact but B becomes`BODY_bravoavo`, caret10. Two distinct beforeinput events each carry BODY_bravo to B and two outgoing Bravo usage requests appear. Earlier A Enter, Escape and later B Enter were the only command keys. That two waiting continuations both operate on fresh B state is a source-supported hypothesis, while the duplicate events/text are direct observations. Original trace and raw remain intact.

Browser context closed, server closed and owned profile removal verified. No execution errors, UI/native apps, global input or clipboard. Mocked usage is not persisted usage; fixed200ms observation window remains the registered boundary. First raw compressed plus complete readable receipt preserve browser version and hashes.

## First candidate

Initial candidate`f66144fcea8e4f434923e45cd650996af7415109`, `/tmp/promptdeck-056-candidate-iF25qJ`, matched content SHA256`80fe6b1efeb313cd9d3e494d47e2713f895e1efaaf71da87b2bfe456f1ad5d68`: unchanged fixed **5/5 cases,25/25 predicates**, baseline2/5,16/25. First requested candidate run, runner/scenario hashes identical, no observer changes or retries. Changed cross/same-field commands preserve exact host states and emit zero insertion/usage; unchanged/ready controls insert Alpha once; Escape then later deliberate B inserts exact Bravo once. Full raw and readable receipts retained. This passing fixed result does not close any independently investigated residual scenario beyond this frozen matrix. Context/server closed and owned profile removed, no execution errors or native/OS input/clipboard.

## Revised candidate

Exact revised`5d75f4e9e1c12eced64104a533be56466e35862b`, same supplied archive path `/tmp/promptdeck-056-candidate-iF25qJ`, newly verified content SHA256`1a179477c4bbccf76218630b50708684237c48c86b521521acd1eac6acbe1d4a`: unchanged fixed **5/5 cases,25/25 predicates**. This is a separately requested revision replay; initial candidate evidence remains intact. Runner/scenario hashes match baseline and initial. Full revised raw/readable receipts preserve exact content provenance despite reused archive path. All fixed host/selection/event/usage predicates pass. No observer changes or retries. Context/server closed and owned profile removed, no errors, native activity, OS input or clipboard. Beyond-matrix residuals remain separately measured.
