# Pre-import recovery discovery v1

Synthetic actual Chromium manager observation, not an accepted product change. [Full raw result](discovery.json) records exact source `ae4a8b3b8195cc9c529ddeb52cc61b80e94f3ed3`, browser version, saved records/settings, downloaded backup envelopes, raw stored string and source/artifact hashes. Original build `/tmp/promptdeck-032-integrated-girYgz/dist`. Disposable profile closed/deleted; no user library, clipboard or external publication.

Run `node .product/evaluations/pre-import-recovery-discovery-v1/run.mjs <dist> <revision> [/tmp/result.json]`. The readable script is the original probe formatted/parameterized and extended to record artifact provenance. Syntax checked; no browser rerun during preservation. Synthetic A/B fixtures and actual preview/REPLACE/apply/download paths remain unchanged.

Observed outcomes (all seven recorded structural checks pass):

- Clean startup has no pre-import copy. Normal Export backup equals saved A and does not create a copy.
- Actual Replace import changes A→B. Normal export correctly returns B; available Restore buttons operate on individual versions, not the pre-import copy. No normal safety-copy retrieval action was found, matching source's write-only key.
- Diagnostic extension-storage extraction returns an unmodified copy exactly matching saved A, and does not mutate current data. Uploading that exact copy through existing import preview/confirmation restores A exactly, including history, default/label, variables, variant and settings.
- Recovery import overwrites the single safety slot with B. It is not backup history. A copy may reflect an attempted import because snapshot creation precedes guarded replacement; failed-import semantics were source-inspected, not fault-injected here.

Extraction is an investigator workaround, NOT an existing user-completable UI route. A later scoped download action is a proposal requiring preregistration/review, not an accepted remedy. Preserve 007 stale import guards, 021 validation and 031 saved-data export semantics. Unsaved drafts are not backed up. Missing/corrupt/legacy copy and race controls belong in the later experiment; never silently repair/delete such copies.

Bounds: one A→B→A cycle/one profile with modest synthetic data. Native Chromium download and actual upload UI were used; keyboard input is not an OS-native shortcut test. No performance, user-discoverability, prevalence or adoption claim. No concurrent prompt/settings race, CLI roundtrip or failed import was measured. Original diagnostic screenshot remains `/tmp/pd-o34-post-import.png`; raw UI text and button lists preserve evidence without requiring that image.
