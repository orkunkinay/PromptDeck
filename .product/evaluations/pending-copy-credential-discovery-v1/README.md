# Pending explicit Copy and later credential classification

Separate defensive discovery from direct-beforeinput insertion. Uses accepted O70 `7b163cdc9a0c1051faf1f2dd5bae13e2d1bab229`, unmodified content SHA `237c8b4b8a6eb581a74065414472f47b3364bcac60814eade95c53567cdb8b05`. [First raw](first-results.json) and [reproducer](run.mjs) preserve three synthetic cases. No product or ledger change.

The actual ready palette offers Ask choices. A page-local synthetic Enter exposes them; the actual Copy selected prompt button's click starts one owned navigator.clipboard.write Promise. The stub stays held while the host changes only the same synthetic input's type to password or autocomplete to one-time-code. No real credential or host text is introduced. The unchanged ordinary control uses the identical held operation. The local Promise then resolves successfully.

| Case after owned write resolves | Post-transition native value reads | Setter writes | Final synthetic text | Usage requests |
| --- | ---: | ---: | --- | ---: |
| Ordinary eligible input | 5 | 1 | `PRE  POST` | 1 |
| Reclassified password | 5 | 1 | `PRE  POST` | 1 |
| Reclassified one-time-code | 5 | 1 | `PRE  POST` | 1 |

All begin at `PRE ;;safe POST`. Setter metadata confirms command clearing occurs while the field is newly protected. beforeinput/input/change are emitted in all three cases. The getter observer counts calls only after classification and before Promise release; it never records returned getter text. Final snapshots invoke the original native getter directly, bypassing that counter. Setter instrumentation records the wholly synthetic clearing value and classification, while host event observers record event names/classification without reading field text. This isolates five production getter calls from observation overhead; it does not identify each call's source stack.

Exactly one clipboard call appears per case: the already-requested held owned write. Its successful local resolution avoids legacy copy/cut or writeText fallback entirely. All navigator clipboard methods are owned replacements; preflight verifies their identity/denials before the measured action. No system clipboard backend is contacted. Usage is an outgoing callback-mocked runtime request, not durable state.

Source mechanism: insertionService.ts:insertOrCopy captures beforeCopy, awaits copyToClipboard, then reads the target again to test staleness. If unchanged it invokes tryDirectInsertion with empty text to remove the command. A credential-classification check is absent from that post-await read/cleanup boundary in the tested accepted bundle. The already-authorized copy completion is distinct from permission to read or mutate the host after it becomes protected.

All cases used explicit headless Chromium, fresh nonpersistent contexts, owned loopback HTML with one synthetic input and no form, and blocked off-origin page requests. No OS keyboard/mouse/window-focus, visible app, user profile, remote page or actual credential was used. No page errors occurred; contexts, browser and server closed. The synthetic keys/clicks are page-local events. No browser rerun or product implementation is part of the recorded first discovery.

A possible later controlled experiment should retain successful already-authorized clipboard completion while skipping protected host reads, cleanup writes/events and stale-action usage after a credential transition. Keep unchanged ordinary cleanup positive. Register separately from direct insertion, and independently distinguish host text edits, user cancellation and copy failure. This discovery does not measure site prevalence, real-user risk frequency, native clipboard compatibility or actual sensitive-data exposure.
