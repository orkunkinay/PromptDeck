# Credential classification at the direct mutation boundary

Defensive synthetic discovery on accepted O70 `7b163cdc9a0c1051faf1f2dd5bae13e2d1bab229`, using unmodified packaged content SHA-256 `237c8b4b8a6eb581a74065414472f47b3364bcac60814eade95c53567cdb8b05`. No product or ledger edits. [First raw](first-results.json) and [reproducer](run.mjs) retain exact local events, value-setter calls, field values and mocked runtime requests.

```sh
node .product/evaluations/credential-transition-discovery-v1/run.mjs EXACT_DIST EXACT_REVISION NEW_JSON
```

Five owned loopback cases run in explicitly headless Chromium, each with a new nonpersistent context and no granted permissions. The page contains only a synthetic input, no form or credentials. A read-only test callback runtime returns one fixed prompt and settings; it records usage attempts without durable storage. The unmodified production bundle executes in the same realm as verified owned clipboard replacements. Preflight exercises only those replacements, confirms denial, then resets counters. All measured cases have zero clipboard calls and no page errors. Contexts, browser and loopback server closed; no desktop, global input, user profile, remote site or real clipboard backend was contacted.

Initial synthetic text is `PRE ;;safe POST`. A local synthetic input event exposes the actual ready palette result; a local synthetic Enter requests direct insertion. In two cases, the host beforeinput handler changes only the same control's classification, to type=password or autocomplete=one-time-code. The raw beforeinput-start and beforeinput-end values are identical: the host does not write text or cancel the event. Prototype value-setter instrumentation records the later production write with its classification. Input/change events and outgoing usage are captured separately.

| Case | Ready palette | Production setter writes | Final value | Usage requests |
| --- | --- | ---: | --- | ---: |
| Ordinary text control | Yes | 1 | `PRE SYNTHETIC-RESULT POST` | 1 |
| Reclassified password during beforeinput | Yes | 1, while password | `PRE SYNTHETIC-RESULT POST` | 1 |
| Reclassified one-time-code during beforeinput | Yes | 1, while one-time-code | `PRE SYNTHETIC-RESULT POST` | 1 |
| Initially password | No | 0 | Original synthetic text | 0 |
| Initially one-time-code | No | 0 | Original synthetic text | 0 |

The two transition cases show that the existing initially-protected-input policy is not rechecked immediately before the direct text setter. In the accepted source, editable.ts:isProtectedInput recognizes password and credential autocomplete. Content controller action paths check it before insertion. insertionService.ts:insertIntoTextInput dispatches beforeinput, then rechecks unsupported email and readonly state before calling setTextInputValue; it lacks the corresponding credential-classification recheck. These are source-supported mechanisms for the observed synthetic result, not a claim about real websites or actual credential disclosure.

A possible later experiment should preregister: after host-only classification changes, retain exact host text and focus/selection, perform zero production setter/input/change/usage/clipboard effects, and preserve ordinary direct insertion plus initially protected controls. Challenge accepted and canceled beforeinput separately, including a host's own intentional text change, so legitimate host writes are not undone and completion is not mistaken for production authority. Reuse existing insertion and clipboard-fallback regressions independently. No implementation or acceptance decision is part of this discovery.

Limits: same-realm callback mock and synthetic keyboard/input events; no MV3 transport, native screen-reader, real credential, site prevalence or user-impact frequency measured. The fixtures establish a specific protective-boundary gap rather than a general security assessment.
