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

## First fixed baseline

The first unchanged frozen run used accepted O59 source `145c576e96afd2864768281784c1062757ad0410` and content SHA-256 `2a67e751c0468b49dbaefd16a8f31086601152d54bb829d79a956bfcd980d903`. The digest matched immediately before launch and in the report. Chromium `149.0.7827.55` completed all twelve groups, with **6/12 groups and 139/156 predicates passing**. Runner and scenario hashes remain those frozen in `afd38f2`. No retry, criterion change, page error, observer failure, guard fault or clipboard attempt occurred. [Complete first baseline](baseline-first.json)

Initial changed-trigger actions, both pending and later Enter, inserted the old command and emitted one usage message. A later confirmed trigger change also retained and inserted its ready command. The fresh-configured, fresh-stale and overlap groups failed the retirement prerequisite at confirmation, while their deliberate fresh-command outcomes remained correct. Same-trigger pending/ready actions, the disabled-host pending action, later same-trigger refresh, a valid ready action before the new reply and the failed-refresh last-known setting all passed.

The pending-key receipt remains consumed before the settings result, including the disabled-host control which then preserves its draft and emits no usage. The baseline therefore preserves the distinction between retiring future authority and recovering an earlier event. At this baseline checkpoint, the candidate trial was unstarted. The full first receipt has SHA-256 `2322291225ae3a12594239d1699d8898b0a23bc2d436d42b9a70eb32b951cfee`.

## First fixed candidate

The first unchanged candidate run used source `707d7f4d1788aa1bff992a62f8ad754a5b2e7d9c` and content SHA-256 `9e5461984efc91b748753f76d2762cc05bdbe4e13e9509a3a00d9d2024c0b454`. The digest matched immediately before launch and in the report. All **12/12 groups and 156/156 predicates passed**, compared with baseline 6/12 and 139/156. Runner and scenario hashes match the frozen baseline exactly. There were no retries, criterion changes, observer failures, page errors, guard faults or clipboard attempts. [Complete first candidate receipt](candidate-first.json)

Confirmed initial and later trigger changes retired the stale command while preserving exact host text, selection and owned DOM focus with no insertion or usage. The overlapping-trigger case retired its old command before accepting the deliberate fresh one. Same-trigger pending and ready execution, fresh commands, disabled-host behavior, a valid ready action before the later reply and failed-refresh retention all preserved their expected outcomes. Earlier pending key events remain recorded as consumed, without replay. These are fixed synthetic outcomes, with independent acceptance and existing loading/pending regressions remaining separate requirements.

The complete first candidate receipt has SHA-256 `b26e029f271eddbe3792e810e48463805b4b6b66fe814e277aa3cd6f195ee8bf`. It contains no private absolute paths and required no publication redaction.
