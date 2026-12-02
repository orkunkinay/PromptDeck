# Popup configured trigger v1

Six fixed synthetic Chromium scenarios for [041](../../experiments/041-popup-configured-trigger.md), frozen before product implementation. Baseline awaits accepted 040 source. Syntax checks establish only that the driver parses.

```sh
node .product/evaluations/popup-trigger-v1/run.mjs DIST REVISION OUTPUT_JSON [IMAGE_DIR]
```

Default `;;`, custom `@@`, and reverted `;;` cases set the trigger through the actual manager field and verify authoritative settings. Each freshly opens the manifest's actual `action.default_popup` resource at 320 px. Guidance must include the exact configured cue. Actual textarea typing must open the matching prompt with that cue and keep the alternate cue inactive. Host strings, settings and complete saved prompts stay exact. No insertion or copy action is invoked. The current synthetic seed library supplies an existing command and expected title; exact records are captured before and after.

The held-read scenario uses custom `@@` and wraps only `chrome.storage.local.get` calls that request `promptdeck.settings`. It calls the original native read and retains the actual reply. The popup must offer nonempty neutral guidance containing neither assumed default `;;` nor custom `@@` while held. Release must display exact `@@`. The rejected-read case injects one named Promise rejection at that same API boundary. Its guidance must avoid either assumed cue and provide a useful settings/manager recovery instruction with the existing enabled Open manager action. These predicates inspect the accessible text and action state, without fixing a final sentence or presentation. The old popup can complete these scenarios without reading settings; its missing held/rejection receipts fail the relevant checks rather than causing the driver to hang.

An explicit observer preflight separately exercises real settings reads with held Promise and callback delivery, confirming actual reply and release. It also awaits the named rejection receipt. The application settings service currently uses the Promise storage API. The rejection observer expressly requires that dialect rather than simulating callback `lastError` semantics without evidence. Reads for unrelated storage keys retain native behavior. The preflight is performed before fixed conclusions. Popup-local storage `set`, `remove`, `clear` and mutating runtime messages are recorded and must remain absent.

The existing Open manager action is clicked in the actual popup resource after the previous manager tab closes. The observer is installed for a new-page event before clicking. The resulting page must have the manifest's options URL, an actual prompt editor and the configured saved trigger. This validates the action itself without relying on an existing tab being refocused. It does not measure browser toolbar invocation or toolbar-popup dismissal.

Every scenario requires unchanged settings, deeply equal prompts and zero popup writes in addition to its specific checks. A scenario passes only when all named checks pass. The runner records script/scenario and production artifact hashes, native settings values, guidance, storage observer receipts and actual host palette strings. Optional screenshots capture each actual popup end state. An incomplete observer run writes completed scenarios and remains a diagnostic record, never a full suite score. If a future correction is needed, preserve that first record and apply the same criteria to both revisions.

The browser uses disposable profiles and synthetic seeded text. The localhost host and Chromium close in `finally`, and the profile is removed. No user profile, system clipboard, external service or product data migration is involved. These are synthetic interaction outcomes. Screen readers, touch keyboards, population frequency, user comprehension and human task time remain unmeasured. Protected editors, distinct punctuation triggers and shortcut ownership are separately assigned independent regression controls.

## Baseline

Exact accepted 040 source `31d5570a2c6e9ecae53502896edfc1287c9ce645` passes **3/6** fixed scenarios and **30/37** named checks. This was the first run, with no observer repairs. [Complete record](baseline.json) and [custom-trigger popup](baseline-custom.png) retain the mismatch and the real manager action outcome.

Default and reverted guidance, normal host trigger activation, inactive alternate cue, exact host strings, unchanged settings/library and actual Open manager all pass. Custom `@@` guidance remains `Type ;; in any textbox.` The old popup never requests settings, so the held/failure cases explicitly record missing read receipts and fail their specific outcomes. Missing requests are product behavior, not evidence that the observer received a native popup request.

The separate observer preflight holds both real Promise and callback storage reads and receives the actual native result on release. The default fixture has no persisted settings key yet, so those replies are empty objects; this is native default-state behavior. The later custom configuration is stored and verified through the manager before its scenarios. The injected rejection is caught with its exact error. All six scenarios retain zero popup writes. Browser, server and profile closed and were removed in `finally`.
