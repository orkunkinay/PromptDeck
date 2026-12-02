# 074. Reconcile settings when a save acknowledgement is lost

## Evidence and hypothesis

A real background save stored the synthetic `!?` trigger. The initiating manager received a test-only rejection in place of the genuine successful acknowledgement. Normal refresh later confirmed the right trigger and displayed its executable cue. The alert still reported that settings were unsaved, and the same trigger remained in the local draft. Then a second manager really saved `::`. The first manager showed its confirmed `::` cue alongside the stale `!?` field. Editing only Theme in the first manager sent the acknowledged `!?` again and overwrote durable `::`. The no-dispatch and ordinary response controls remain distinct. [Discovery and external-update follow-up](../evaluations/settings-acknowledgement-discovery-v1/)

A read-only confirmation should reconcile only the fields whose submitted values are durably confirmed and whose local edit generations still match the submitted generation. Clear the resolved alert and retire those confirmed fields. Keep unmatched or newer local drafts. Later settings saves should carry the current unrelated preferences rather than an already confirmed draft. Preserve the executable cue's confirmed meaning.

## Challenge and validation

Keep the existing local settings controls, queue and Workspace alert. The fix should neither issue an automatic write retry nor claim success from a synthetic error. Capturing the confirmed receipt may require a fresh read. A read that fails or a value that differs must leave the user's unresolved draft and actionable feedback. Keep any informational uncertainty separate from a guaranteed claim that data was not written.

Freeze a real-write/failed-response case on an owned headless extension profile. Require exact durable confirmation, correct cue, the correct visible trigger, dismissal of the false failure alert and no unintended writes. Follow with an actual second owned manager edit to a different trigger and an ordinary first-manager Theme change. Verify the new trigger stays visible and durable while the Theme saves. Separate the held-notification fixture from ordinary refresh behavior.

Independently verify a no-write failure, a newer deliberate edit while confirmation is pending and a genuinely unconfirmed read. Exact authored text and the confirmed cue should retain their separate meaning, and direct successful editing and user-initiated recovery should still work. Preserve existing O71 live typing, held response, failed-save/external preferences, acknowledged-key and viewport checks. No new controls, settings schema, dependency or cross-tab transaction guarantee is needed. Human timing and incidence remain unknown.
