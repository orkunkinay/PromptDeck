# Discovery of malformed backup preference handling

Status — material discovery only. No product source or import policy is changed.

## Actual observations

A backup containing valid synthetic prompts and `disabledHosts: "SYNTHETIC INVALID NON-ARRAY"` passed the actual manager's preview. Replace committed the incoming prompt and removed the previous record, then the real background rejected SETTINGS_SAVE. Merge and update committed the added prompt and then received the same settings rejection. In both cases, the saved settings remained exactly as before. The existing UI reported the partial outcome accurately. [Complete first receipts](discovery-first.json)

| Actual route | Prompts afterward | Saved disabledHosts afterward | Receipt |
| --- | --- | --- | --- |
| Browser malformed Replace | Incoming owner only | Original valid array | Prompts imported, settings/update failed |
| Browser malformed Merge and update | Original and incoming owners | Original valid array | Prompts imported, settings/update failed |
| Browser malformed Merge safely | Original and incoming owners | Original valid array | Import complete |
| Browser valid Replace | Incoming owner only | Incoming valid array | Import complete |
| CLI malformed Replace | Incoming owner only | Malformed string | Status 0, Imported |
| CLI malformed Merge and update | Original and incoming owners | Malformed string | Status 0, Imported |
| CLI malformed Merge safely | Original and incoming owners | Original valid array | Status 0, Imported |
| CLI valid Replace | Incoming owner only | Incoming valid array | Status 0, Imported |

Every browser apply wrote a safety copy whose complete prompts and settings exactly matched the real pre-attempt state. Its earlier synthetic safety point was replaced by that latest snapshot. The malformed Replace therefore removed the old record from the current library while retaining it in the safety copy. This establishes a recoverable partial mutation. Merge safely deliberately preserves current settings and makes no SETTINGS_SAVE request, which is an important mode distinction.

The real background replies are recorded in order. For the two malformed settings-applying routes, PROMPTS_REPLACE_ALL returned `{ "ok": true }`, followed by SETTINGS_SAVE returning `{ "ok": false, "error": "Invalid SETTINGS_SAVE message: settings must be valid settings." }`. The observed status was `Prompts were imported, but settings or the manager could not be refreshed. Invalid SETTINGS_SAVE message: settings must be valid settings.` No response or validation failure was injected.

All CLI imports returned status 0 and empty stdout. Exact printing of `/incoming-owner` then returned the intended synthetic body in all four cases. The malformed CLI library remains readable in this tested path. The demonstrated file-store issue is acceptance and persistence of an invalid known preference type. No cross-store atomicity failure or downstream crash was measured.

## Reproduction and boundaries

```sh
node .product/evaluations/backup-settings-discovery-v1/run.mjs /tmp/promptdeck-061-accepted-9Au15d NEW_RECEIPT.json
```

The runner verifies accepted source `0b1cd03fb6bacf7c6b50772107e3e1b598e3f90f` through pinned package digests. CLI SHA-256 is `c45b4fe3a6bb42fdfbcdd29a6893590de891a051ec00119b428380d0b024c392`, content SHA-256 is `727697638a7f676e30e9e7f7eb930b39d606557b9b6256ba994fcd3176ca808a`, and manager HTML/options digests are included in the report. The first run used Chromium `149.0.7827.55`. Four browser and four CLI observations completed with no observer/page errors, guard faults or clipboard attempts. The complete first receipt has SHA-256 `e373c04cccc3fa5d0a427df3f69646ad990216401ee30ad77f72c48b347295fb`.

The actual unpacked extension ran explicitly headless in an owned disposable profile, with genuine IndexedDB, chrome.storage and background validation. It loaded no user profile. DOM-dispatched file-change events created a synthetic File without an OS chooser. Mode selection and Apply used DOM clicks. Confirmation used a native value setter and untrusted DOM input event. No OS keyboard, mouse, focus control, visible user UI or clipboard backend was used. The package itself managed focus inside its owned headless dialog.

The read-only traffic observer forwards each actual Chrome runtime request once and records its real response. It does not substitute a runtime or fake settings validation. Before applying, the runner resets the owned synthetic prompts, valid saved settings and previous safety point. It records complete normalized prompts, raw IndexedDB records, settings replies, raw stored preferences, exact safety-copy string/data, UI text and messages before preview and after apply. The packaged CLI uses the same incoming backup objects with explicit owned library paths, a restricted child environment and closed stdin. No native editor or copy command runs. [Runner](run.mjs) · [Synthetic fixtures](fixture.json)

Guard preflight verifies denial of four clipboard APIs and copy/cut execCommand, then resets counters. Every final browser snapshot verifies guard identity and zero subsequent calls. All owned browser/profile assets closed and were removed after the single run. Failures and partial active observations would remain in the first report. No retry occurred.

## Distinct opportunity and challenge

Shared backup validation merges raw preference values over defaults without structural checks. Browser runtime validation requires a string array for disabledHosts and validates other known settings. The browser import applies prompt replacement before sending settings. The CLI writes both sections into its file library without that browser domain check. [Backup normalization](../../../src/shared/backup/validateBackup.ts) · [Browser apply order and partial receipt](../../../src/options/main.tsx) · [Runtime setting validation](../../../src/background/index.ts) · [File import transaction](../../../src/core/library.ts)

This concerns a malformed known preference that can be recognized before authoring starts. It is distinct from a changed import preview, uncertain/lost response or competing prompt owner. The existing guarded prompt write and partial-outcome feedback worked in these observations. A small next hypothesis could validate preferences before mutation for modes that apply them, avoiding a recovery step on predictable invalid input.

The policy needs to preserve legitimate domain behavior. Missing legacy preference fields currently receive defaults. Omitted settings, forced telemetry-off normalization and unknown extension fields need explicit compatibility controls. Merge safely intentionally ignores imported preferences, so preserving or rejecting its otherwise-valid prompts deserves a separate preregistered choice. An alternative hypothesis is to discard malformed preferences with a clear warning, though that changes settings-applying semantics. No such choice was implemented here.

Affected users could include people restoring hand-edited, damaged or older backups across browser and file libraries. Population frequency and real-user harm are unknown. The evidence demonstrates one controlled known-field type mismatch, with working valid and settings-ignoring controls. Further enum, nested-preference, legacy and notification-failure cases belong to a future frozen comparison.
