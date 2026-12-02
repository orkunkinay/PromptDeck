# 061. Invalidate a palette command when the confirmed trigger changes

Accepted after checking equivalent stored settings.

## Evidence and hypothesis

With the first settings reply held, the accepted browser content script recognised a synthetic command under the default `;;` trigger. Once the stored trigger was confirmed as `@@`, that already-open command could still insert. Both Enter before the reply and Enter afterward produced the exact body and an outgoing usage request. Same-trigger, disabled-host and newly typed configured-trigger controls showed distinct outcomes. [Discovery](../evaluations/palette-trigger-readiness-discovery-v1/)

When a successful settings response changes the trigger, retire any active command parsed under the prior setting before refreshing its result. A provisional or previously configured trigger should lose its authority to edit after the product confirms a different one. Preserve legitimate use with the same setting and allow the active configuration to start a fresh command.

## Challenge

The controller updates settings and recomputes results from the existing command. The command carries a query and replacement offsets derived under the earlier trigger. The smallest trial invalidates that command on a confirmed trigger transition, before reusing it or continuing a pending action. It keeps earlier loading and fallback behavior in scope as controls. This does not recover a key the old palette already owned before the reply. A policy for when keyboard handling starts requires separate evidence.

## Criteria to freeze before implementation

1. Under a held initial settings reply, issue the old provisional trigger and request insertion before release or after it. After a confirmed different trigger, preserve exact host text, selection and focus with zero insertions, usage or clipboard effects from the stale command.
2. Same-trigger pending and ready actions retain exact single insertion. Typing a fresh configured trigger after readiness inserts as expected. A newly typed stale trigger remains a host edit. Keep disabled-host and failed-refresh last-known settings controls.
3. Include a ready palette whose stored trigger changes during a later refresh, and an overlapping pair of configured trigger strings if the fixture can reliably exercise their parsing. Keep exact packaged fixed and independent evidence, no native UI or real clipboard, and regress existing pending and loading cases.

## Effective trigger equivalence

The parser treats an empty stored trigger as the default `;;`. The backup settings model can retain an empty string. Compare empty and explicit default responses in a separate holdout before accepting the change. Same effective triggers should preserve an already legitimate command and insert its body once during initial and ready refresh paths.

[Equivalent trigger holdout](../evaluations/confirmed-palette-trigger-v1/equivalent-trigger.mjs)

## Results and decision

The final fixed suite improved from 6/12 groups and 139/156 checks to 12/12 and 156/156. Independent receipts improved from 3/6 to 6/6. A confirmed trigger change retires a command already open under the old trigger. It preserves exact host text, selection and focus with zero insertion and usage. Fresh commands, overlapping trigger strings in the fixed suite, same-trigger actions and last-known settings after a failed refresh retained their expected behavior.

The first candidate passed both original suites but cancelled all four equivalent-trigger controls. Stored empty strings and the explicit default both parse as `;;`. The final revision compares both settings through the existing parser normalizer. It recovers all four startup and later-refresh controls while retaining the changed-trigger results. Raw saved settings remain as supplied.

Commit `0b1cd03` matches the independently tested content artifact. Prior guarded insertion, loading, protected host, clipboard and unrelated-field cases pass. These are synthetic headless settings-callback and outgoing-usage observations. The action guard takes effect upon successful confirmation. A key already consumed while earlier settings were active stays consumed.

[Fixed comparison](../evaluations/confirmed-palette-trigger-v1/) · [Independent final review](../evaluations/confirmed-palette-trigger-v1/independent/final-review.md) · [Integration receipt](../evaluations/confirmed-palette-trigger-v1/integrated-verification.json)
