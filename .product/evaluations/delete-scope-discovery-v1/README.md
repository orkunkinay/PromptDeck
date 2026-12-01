# Delete-scope discovery v1

Read-only synthetic actual manager observation, not a product acceptance. [Raw result](discovery.json) records exact audited034candidate `3d5526643852529ab5f46df80e0e8ae342bf0c8e`, Chromium/version and artifact SHA256 provenance. Build `/tmp/promptdeck-034-integrated-UVnyVy/dist`. One disposable profile/local synthetic A/B fixture; profile closed/deleted. No user data, clipboard, source changes or external publication.

Replay `node .product/evaluations/delete-scope-discovery-v1/run.mjs <dist> <revision> [/tmp/result.json]`. It performs actual Replace A→B to establish pre-import copy A, downloads that copy, dismisses the first delete confirmation, accepts the second, then checks persisted data/reload and downloads again. IndexedDB meta inspection is read-only. The readable portable runner preserves the corrected actual flow, parameterizes source/revision/output and adds provenance; syntax checked without a browser rerun during preservation.

Eight structural checks pass:

- Cancellation preserves exact active prompts, settings, raw copy and meta.
- Confirmed deletion removes all active saved prompts immediately.
- Reload does not reseed examples.
- Settings remain exact.
- Raw pre-import copy remains exact.
- Meta seeded marker remains exact (`seeded:true`).
- Before/after recovery downloads have identical bytes.
- Downloaded copy still contains complete synthetic saved A.

The action says **Delete all data** and actual native confirm says **Delete all PromptDeck data from this browser?** Yet saved prompt text survives in the pre-import copy. This establishes a scope mismatch, not evidence that retained settings/recovery should be erased. Product management selected a subsequent narrow copy proposal **Delete all library prompts**, with confirmation scoped to prompts/versions in the current library; this discovery does not implement or accept it. No broader reset or secure-erasure claim is supported.

## Observer correction and limits

[Initial observer error](initial-observer-error.txt) is preserved with original/corrected script hashes in raw provenance. The initial probe awaited click completion before dismissing its blocking native confirmation, causing a5second click timeout. The corrected probe registers a one-shot dialog handler BEFORE click, captures its type/message and immediately dismisses/accepts only that disposable profile's dialog. No fixture, criteria or product behavior changed; the first attempt is an observer failure, not a product click failure. Both profiles closed in finally. The correction did not silently bypass confirmation.

Only one copy-present accepted deletion plus cancellation was completed. No separate no-copy deletion, concurrent-tab race, failure injection or full-storage forensic audit. Operational state notification is outside equality assertions. Downloaded files intentionally persist in the isolated artifact directory and are outside extension deletion scope. No performance, adoption, human expectations or OS-native keyboard claim. Original screenshot remains `/tmp/pd-o35-after-delete.png`; raw exact dialog messages/settings/snapshot/download text preserve the evidence independently.
