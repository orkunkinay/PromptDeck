# Fixed confirmed-trigger comparison

Frozen before the O61 baseline and product trial. Twelve synthetic groups exercise the exact production content bundle on an owned headless loopback page, using a callback runtime with independently held prompt-list and settings replies. This suite changes no product source. [Scenarios](scenarios.json) · [Runner](run.mjs)

```sh
node .product/evaluations/confirmed-palette-trigger-v1/run.mjs SOURCE_DIST REVISION OUTPUT.json EXPECTED_CONTENT_SHA256
```

Supply the named accepted archive's dist directory, revision and exact content digest when the coordinator identifies the later O59/O60 comparator. The runner checks that digest before launching a browser. No actual baseline is authorized by this preparation alone. The output records the supplied and observed digest, runner/scenario hashes, browser version and complete receipts. Syntax checks are the only completed validation at freeze.

## Frozen cases

- Initial factory `;;` command followed by confirmed `@@`, with Enter waiting before the reply and with Enter dispatched afterward. Preserve the exact draft, selection and owned DOM focus, retire the stale palette and emit zero usage or clipboard effects after confirmation.
- Initial same-trigger pending and later Enter controls. Both retain exact single insertion and one usage message.
- Fresh configured `@@birch` and fresh stale `;;birch` after readiness. Observe retirement before the deliberate new input, then preserve the configured insertion and ordinary stale-trigger host edit respectively.
- Initial disabled-host pending control. The original key has already been consumed, while the confirmed host setting retires the palette and preserves the draft without insertion or usage.
- A ready `@@` palette followed by a later confirmed `##` setting. Invalidate its open command before a subsequent Enter. A later `@@` to `@@` refresh retains ready insertion.
- A ready action deliberately dispatched while a later settings reply is still held. The last confirmed configuration remains authoritative at that moment, so the valid insertion finishes exactly once and remains unchanged after the later reply.
- A failed later refresh which proposed `##`. Retain the last confirmed `@@` command and its valid insertion.
- Overlap `;;` to `;`, followed by a fresh `;birch` action. Require retirement on the confirmed change even though a new parser could find an overlapping trigger, then verify an exact fresh insertion with no extra delimiter.

Each case captures whole host text, selection and owned DOM focus before the relevant settings result, at confirmation and after the action. Successful insertion must produce exactly `BEFORE\nBIRCH-EXACT Ω\nUse the saved instructions.\nAFTER`, with the caret before the final suffix and one usage message. Invalidated or stale actions preserve the exact captured host snapshot and emit none. A separate predicate records the pending key's earlier `defaultPrevented: true` and `trusted: false`. A later unowned key must be unconsumed. These receipts measure the extension's handling of synthetic events. They do not replay keys or measure OS input.

## Boundaries and guards

The startup loading preview is distinct from the action after a settings result. Invalidating a stale command cannot restore a key already consumed while settings were unknown. Full startup keyboard policy remains a separate decision. The fixed comparison deliberately preserves existing pending-key consumption in its controls.

The browser launches headless with fresh in-memory contexts, zero granted permissions and loopback-only page routing. The runner uses evaluate-dispatched DOM input/key events and focus inside its owned DOM. It uses no OS keyboard, mouse, focus controls, user windows, native UI, persistent/user profile, real clipboard backend or durable prompt library. Settings and usage receipts are controlled runtime messages, without a real extension service worker. General website compatibility, adoption and human behavior remain unmeasured.

All four navigator clipboard methods reject in the owned fixture. Copy/cut through execCommand return false. Before production content runs, six preflight calls verify those guards. Every snapshot checks their identities and zero subsequent clipboard calls. A guard or observer failure stops the run, saves an incomplete report with the active case's available observations, and propagates the error. Contexts, browser and loopback server close in finally blocks. There are no retries.

After the candidate, the existing pending-insertion and loading-status comparisons still require their own unchanged regressions. This suite covers the trigger transition and its immediate controls without expanding those scenarios or changing their criteria.
