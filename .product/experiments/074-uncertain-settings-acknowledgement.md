# 074. Reconcile settings when a save acknowledgement is lost

Accepted as `bd5bdd1` after the exact fixed, independent and prior-trigger comparisons.

## Evidence and hypothesis

A real background save stored the synthetic `!?` trigger. The initiating manager received a test-only rejection in place of the genuine successful acknowledgement. Normal refresh later confirmed the right trigger and displayed its executable cue. The alert still reported that settings were unsaved, and the same trigger remained in the local draft. Then a second manager really saved `::`. The first manager showed its confirmed `::` cue alongside the stale `!?` field. Editing only Theme in the first manager sent the acknowledged `!?` again and overwrote durable `::`. The no-dispatch and ordinary response controls remain distinct. [Discovery and external-update follow-up](../evaluations/settings-acknowledgement-discovery-v1/)

A read-only confirmation should reconcile only the fields whose submitted values are durably confirmed and whose local edit generations still match the submitted generation. Clear the resolved alert and retire those confirmed fields. Keep unmatched or newer local drafts. Later settings saves should carry the current unrelated preferences rather than an already confirmed draft. Preserve the executable cue's confirmed meaning.

## Challenge and validation

Keep the existing local settings controls, queue and Workspace alert. The fix should neither issue an automatic write retry nor claim success from a synthetic error. Capturing the confirmed receipt may require a fresh read. A read that fails or a value that differs must leave the user's unresolved draft and actionable feedback. Keep any informational uncertainty separate from a guaranteed claim that data was not written.

Freeze a real-write/failed-response case on an owned headless extension profile. Require exact durable confirmation, correct cue, the correct visible trigger, dismissal of the false failure alert and no unintended writes. Follow with an actual second owned manager edit to a different trigger and an ordinary first-manager Theme change. Verify the new trigger stays visible and durable while the Theme saves. Separate the held-notification fixture from ordinary refresh behavior.

Independently verify a no-write failure, a newer deliberate edit while confirmation is pending and a genuinely unconfirmed read. Exact authored text and the confirmed cue should retain their separate meaning, and direct successful editing and user-initiated recovery should still work. Preserve existing O71 live typing, held response, failed-save/external preferences, acknowledged-key and viewport checks. No new controls, settings schema, dependency or cross-tab transaction guarantee is needed. Human timing and incidence remain unknown.

## Results and decision

The manager uses its existing post-write refresh to obtain authoritative settings after an uncertain reply. When the queue is idle and its edit generation has not changed, matching confirmed fields retire from the local draft. A notice clears once all submitted values are confirmed. Unmatched and newer edits stay local. The notice describes uncertainty until confirmation, and recovery performs no automatic write.

The calibrated fixed before-state improves from 2/4 and 30/37 to 4/4 and 37/37. The committed `!?` loses its stale warning and draft, a later actual `::` stays visible and durable, and an unrelated Theme edit stores dark without replaying the trigger. Only deliberate saves occur. The no-dispatch failure retains the new text and previously saved cue, and ordinary controls complete as expected. [Fixed comparison](../evaluations/settings-acknowledgement-v1/fixed/)

Independent actual MV3 checks improve from 2/3 to 3/3. A held real read precedes the newer input in both builds. The exact latest `<>` remains visible and saves with two deliberate writes. Actual read unavailability leaves the old cue and the retained draft. The notice now describes unconfirmed settings rather than contradicting the real store. One injected read-failure page error remains in both runs. [Independent review](../evaluations/settings-acknowledgement-v1/independent/candidate-review.md)

The accepted package matches the reviewed candidate byte for byte. O71 natural typing, held acknowledgements, both external-edit holdouts and the two visible Workspaces all pass. Root types, 268 unit tests, 10 scoped headless smoke tests, popup and import comparisons, CLI and browser builds and offline VS Code checks pass. Eight optional IndexedDB cases remain skipped. [Integrated receipt](../evaluations/settings-acknowledgement-v1/integrated-verification.json)

The four ordered experiments use synthetic response faults and real local stored settings. Human cadence, frequency and arbitrary simultaneous full-settings transactions remain open. Native UI was outside the run. This experiment occupied about five elapsed minutes in the current checkpoint, with earlier discovery prepared in parallel. Token and monetary accounting were unavailable.

## Evaluation method update

One exact baseline snapshot retained the old cue after the nominal wait. The first raw 29/37 remains. The observer now waits for an actual delivered settings-read receipt and two paint ticks after unholding notifications. It makes no value or reply-count demand when scoring completion. The paired baseline captures the expected confirmed cue and scores 30/37. The fixed scorer remains unchanged. The benchmark development skill records this distinction between a late measurement and a correctness result.
