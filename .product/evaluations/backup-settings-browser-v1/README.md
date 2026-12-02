# Fixed browser backup-settings preflight comparison

Frozen preparation for O64, derived from discovery `c014e6a`. The trial uses the actual headless unpacked MV3 manager, real background validation, IndexedDB and chrome.storage. It changes no product source. [Preregistration](../../experiments/064-backup-settings-preflight.md) · [Original discovery](../backup-settings-discovery-v1/) · [Frozen fixture and cases](fixture.json) · [Runner](run.mjs)

```sh
node .product/evaluations/backup-settings-browser-v1/run.mjs EXACT_SOURCE REVISION NEW_RECEIPT.json OPTIONS_SHA256
```

The accepted baseline is `/tmp/promptdeck-063-accepted-x67ZEm`, revision `4fd8c59569265945deafdf6d7e9779b6b9cb5b89`, with options digest `4f36dc3489187ef8652c2f20d19fb70c0045007d653e562fcf5f98507ef24a72`. Its manager HTML and options JS are byte-identical to the discovery. The supplied options digest is checked before launch. The report records exact HTML, options, background and manifest digests, source revision, browser version and runner/fixture/guard hashes. Existing output is never overwritten.

## Ten frozen groups

- Malformed disabledHosts in Replace and Merge/update.
- Malformed theme enum in Replace and nested favorite-host value in Merge/update.
- Malformed preferences through Merge safely, preserving that prompt-recovery route.
- Valid Replace and Merge/update.
- Partial preferences with an unrelated field and incoming telemetry-on value. Preserve defaults, the unrelated field and forced telemetry-off normalization.
- Schema-zero settings with an empty trigger and telemetry-on value. Preserve migration/default behavior, the empty trigger and forced telemetry-off normalization.
- Omitted settings in Replace, preserving established default-setting semantics.

Both the current and incoming synthetic records have two saved versions. Cases begin with the same current prompts, valid settings and an earlier valid safety-copy string. The backup identities are distinct, which isolates preference validity from ownership conflicts. Raw data and runtime response receipts are recorded before preview, after choosing a mode and after the action. Mode selection and disabled controls are recorded separately from saved state.

## Fixed outcomes

For the four malformed settings-applying groups, require complete prompt and raw IndexedDB record/history equality, exact normalized and stored preferences, unchanged safety-copy bytes and no acknowledged prompt/settings writes after the before-snapshot. A safely disabled mode, disabled Apply or rejected handler is supported. Capture the mode state before deciding whether Apply can be attempted. The interface must render an invalid-settings explanation with explicit Merge safely recovery guidance and no success or partial-commit receipt.

Notice extraction collects rendered non-button paragraph/status/alert text and existing status spans, with geometry recorded. Menu buttons and their descriptions are excluded, so the pre-existing Merge safely option alone cannot satisfy guidance. A notice must itself identify invalid or unusable settings/preferences and mention Merge safely. Rendered notice text must exclude the synthetic raw-value canary. This does not prescribe the new notice's exact wording or layout.

Successful groups require exact saved prompts, full version histories, expected settings and telemetry-off state. Merge safely must remain available and preserve current settings. Replace has only the incoming record, while Merge/update and Merge safely retain both distinct records. Every successful group must report completion and update the safety copy to exactly the real pre-attempt prompt/settings data. Compatible unknown fields and legacy normalization are checked through saved values.

## Isolation and observation

Every browser page is owned and explicitly headless, using a disposable automation profile with no user data. Setup resets its synthetic library, preferences and safety copy through actual APIs. The message wrapper forwards every real request once and logs the actual response, without substituting validation, pausing replies or injecting failures. File selection uses an owned File/DataTransfer and DOM change event, mode/apply uses DOM clicks, and confirmation uses a native value setter plus untrusted DOM input. Package dialog focus stays inside the owned headless DOM. OS input, user-window/focus control, native file choosers and clipboard backend are outside the trial.

The reused guard verifies four owned clipboard denials and false copy/cut execCommand results, then resets counters. Final snapshots require unchanged guard identity and zero subsequent calls. Page/observer faults stop the sequence and remain in the first receipt with partial active-case observations. Context and owned temporary assets close in finally blocks. No retry or candidate run is part of preparation.

Preparation validation is syntax and static case checks only. Freeze this observer and fixture before the allowed first baseline. Existing stale-preview, ownership and genuine postcommit-failure regressions retain their independent criteria and runs.
