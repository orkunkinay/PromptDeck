# Delayed first refresh insertion discovery

Three bounded synthetic probes used exact accepted 720a9ae20572238ec193dbf5f26900321f11241f, Chromium 149.0.7827.55 and the unchanged built content script. Its SHA-256 is recorded in provenance.json. This is headless browser execution of the production content bundle with a **test-only mocked runtime boundary**, not a complete extension/background evaluation.

The loopback page has two owned textarea fields. A fake chrome.runtime.sendMessage queues the initial PROMPTS_LIST callback, returns controlled settings immediately and records usage messages. Two distinct synthetic records map /alpha to BODY_alpha and /bravo to BODY_bravo. Synthetic DOM InputEvent and KeyboardEvent dispatches and DOM focus act only inside this isolated headless page; no physical keyboard, mouse, OS focus, graphical terminal, native app, user profile or clipboard is accessed. Insertion runs in prefer-direct mode.

| Probe | Observed result |
| --- | --- |
| Hold first list; type ;;alpha in A; Enter A; focus/type ;;bravo in B without Enter; release list | A remains ;;alpha; B becomes BODY_bravo; active element is B; one PROMPTS_RECORD_USAGE for bravo |
| Hold first list; type ;;alpha in A; Enter A; retain target; release list | A becomes BODY_alpha; B remains empty; active element A; one usage message for alpha |
| Release first list; type ;;alpha in A; wait for selected Alpha text; Enter A | A becomes BODY_alpha; B remains empty; active element A; one usage message for alpha |

The first result demonstrates that an earlier pending insertion request can adopt a different current field and command after the awaited first refresh. It does not measure the likelihood of naturally slow extension reads or user exposure. Usage evidence is the outgoing runtime message, not real persisted usage: the background is mocked. Only two controlled textarea records were tested. Rich editors, loading error paths, clipboard mode and actual cross-origin host behavior were not evaluated.

Source explanation: insertSelected awaits refreshData before capturing command, editable, selected prompt and insertionAttempt. While awaiting, normal input can change those values. The later isCurrent guard protects the newly captured B state rather than the A intention that initiated Enter. A prospective experiment should freeze the original command/target attempt before the first await and reject changed intentions while retaining the unchanged pending positive. This is a hypothesis, not an implemented fix.

The first run completed both pending probes but its ready control timed out: its visibility observer incorrectly looked for palette text in document.body.innerText, whereas the palette uses an open shadow root. initial.json retains the full original run and timeout; initial-observer.mjs.gz preserves its executed source. The corrected runner searches shadow-root text. Only the ready positive was rerun; ready-control.json preserves that run. Shadow-root text includes stylesheet/hidden text and is not presented as visible copy or a visual-quality assessment. No claim is made about loading/no-match wording from the initial empty body-text observer. Both contexts and loopback servers closed, and both owned profiles were removed in finally blocks.

```sh
node .product/evaluations/pending-refresh-insertion-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/pd056.json
# To run only the corrected ready positive:
node .product/evaluations/pending-refresh-insertion-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/pd056-ready.json ready-control
```

Evidence supports a bounded ownership experiment. It is discovery evidence, not a preregistered acceptance benchmark or real-user feedback. No production, ledger, user state or extension data was modified. No timing or adoption claim follows.
