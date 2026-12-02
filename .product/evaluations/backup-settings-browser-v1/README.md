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

## First fixed baseline

The first unchanged run followed observer freeze `35a216f` and used accepted O63 source `4fd8c59569265945deafdf6d7e9779b6b9cb5b89`. Options SHA-256 `4f36dc3489187ef8652c2f20d19fb70c0045007d653e562fcf5f98507ef24a72` matched immediately before launch and in the report. Chromium `149.0.7827.55` completed all ten groups, with **6/10 groups and 82/106 predicates passing**. Runner, fixture and reused guard hashes are retained. No observer/page error, guard fault, clipboard attempt or retry occurred. Owned browser/profile assets closed and were removed. [Complete first baseline](baseline-first.json)

All four malformed settings-applying groups changed prompt records and histories, received an acknowledged prompt write and replaced the previous safety-copy string before settings validation rejected the preference. Saved preferences remained exact. The new safety-copy data correctly captured the real pre-attempt state. The partial-import notice accurately described the commit, while the expected preflight rejection and Merge safely recovery guidance were absent. Raw malformed canaries did not appear in the captured notices.

All six recovery and compatibility groups passed. Merge safely preserved preferences and imported exact versions. Valid Replace/update, partial preferences with an unrelated field, telemetry normalization, schema-zero empty-trigger settings and omitted settings retained their established outcomes. This baseline preserves their positive evidence separately from the malformed-input failures. At this baseline checkpoint, the candidate was unstarted.

The complete first baseline receipt has SHA-256 `f6c25cc52a59628a0ab2899887c90971c86728357ef22c30cb0163d007391716`, with no private absolute paths and no additional publication redaction.

## First fixed candidate and observer limit

The first unchanged candidate run used `bb10f3e94cabb104521f5c58443541adb99aae46` with options digest `60ca97f12b07362b2be599c87f3e782c3802b4ef1e495a324579207c8d691f05`, matching immediately before launch and in the report. All **10/10 groups and 106/106 predicates passed**, compared with baseline 6/10 and 82/106. Frozen runner, fixture and guard hashes match baseline. No observer/page error, guard fault, clipboard attempt or retry occurred. All owned browser/profile assets closed and were removed. [Complete first fixed candidate](candidate-first.json)

The four rejected inputs preserved exact prompts, raw histories, saved settings and the original safety-copy bytes, with no acknowledged writes. All six compatibility/recovery groups retained their expected outcomes. The first raw receipt has SHA-256 `7c16f26683934466b4a53c43dd1ebbb25853d0a0fdfe8ddd595cf91694667b56`.

The recovery-guidance predicate has a retained limitation. It verifies rendered non-button text and geometry, while an open native HTML dialog can make background content inert or obscured. In all four rejected first-candidate cases the dialog stayed open. The notice appeared as roleless page feedback, including one in-viewport rectangle and an offscreen sidebar paragraph. That frozen pass establishes the text's presence and exact no-effect behavior. It does not establish accessible current feedback inside the active modal. Separate independent modal feedback review is required, and acceptance awaits the feedback revision. The original result and criteria remain unchanged.

## Fixed replay of the feedback revision

The unchanged fixed suite replayed exact revision `7f8d4a7765ac8904b27fb668d6cd96e30118a423` with options SHA-256 `4808dfbbafe21719814d45ad0d361f47dfa5ed7b522bf0b740cda592b8aae879`. The digest matched before launch and in the report. All **10/10 groups and 106/106 predicates passed**, with identical runner, fixture and guard hashes. No observer/page errors, clipboard attempts, guard faults or cleanup anomalies occurred. Owned headless assets closed and were removed. [New fixed receipt](candidate-final.json)

All four rejected groups now record an additional in-viewport recovery notice with role status. Exact no-effect checks and all compatibility/recovery outcomes remain passing. The frozen text oracle still has the stated modal-accessibility limit, so independent AX/hit-testing evidence supplies that separate assessment. This replay launched no supplemental inspection. The original first-candidate receipt remains byte-identical and available.

The new fixed receipt has SHA-256 `81417ab03b9e39d1aa5cc09fa0bf1312a7cee4ae9a097262255537f73e593e3b`, with no private absolute paths or publication redaction.

## Fixed replay of the third revision

The original frozen suite replayed `e3b8f1d4d0789233d21093fd91104276161afdb6` with options SHA-256 `968fd84255ce3863aba14e6e57a482899ef10a20925ea2962c1b182e7fb237dc`, checked before launch and recorded in the result. All **10/10 groups and 106/106 predicates passed**. Runner, fixture and guard hashes match baseline. There were no observer/page errors, clipboard attempts, guard faults or cleanup anomalies. Owned browser/profile assets closed and were removed. [Distinct third receipt](candidate-third.json)

Both prior candidate receipts remain byte-identical. This run preserves the original text-oracle scope and adds no supplemental inspection. Active-dialog hit testing, AX and modal keyboard behavior remain the separate independent review's responsibility. The third receipt has SHA-256 `a48d9438ea32560ec181ddfda7d87a60fd27c08f9dc9226cc46c12dc5bda984a`, with no private absolute paths or publication redaction.

## Fixed replay of the fourth revision

The original frozen suite replayed `074d329619ebfd9b53eeb9efecb40e27d2eda990` with options digest `01e1fd741b952674403f6dc0f3dee259540bdc12322e934fe0daa1231ae2a13e`, checked before launch and recorded in the result. All **10/10 groups and 106/106 predicates passed** with unchanged runner, fixture and guard hashes. There were no observer/page errors, clipboard attempts, guard faults or cleanup anomalies. Owned browser/profile assets closed and were removed. [Distinct fourth receipt](candidate-fourth.json)

All three earlier candidate receipts remain byte-identical. The replay adds no supplemental inspection and retains the original text-oracle limit. Independent review owns visible recovery, active-dialog hit/AX and keyboard behavior. The fourth receipt has SHA-256 `6e21f59dd718786c618a19eac5dc8af149555a115036177b0caedc45b555dcf2`, with no private absolute paths or publication redaction.
