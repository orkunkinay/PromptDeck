# Concurrent backup import baseline

Run `node .product/evaluations/import-staleness-v1/reproduce-baseline.mjs ./dist` from the repository with built extension and Playwright Chromium. The probe uses two options-manager tabs in one disposable profile. One previews the export of the five seed prompts. The other creates and saves a sixth synthetic prompt. The first tab sees the new prompt in its sidebar before applying the earlier preview with Merge safely.

The affected revision reported success and the saved sixth prompt disappeared from the library. Counts were five at preview, six immediately before Apply and five after Apply. This measures persisted prompts in a synthetic Chrome library. It does not measure the frequency of the user workflow. [Recorded observation](baseline.json)

## Guarded candidate probes

Run `node .product/evaluations/import-staleness-v1/guard.mjs /path/to/source` with the repository dependencies installed. It bundles the selected repository implementation and drives it in Chromium's native IndexedDB. The 11 cases exercise stale additions, content edits, deletion, usage, two simultaneous guarded replacements, legacy replacement, empty expectations, ordering of Unicode IDs and 5,000 records, and a notification failure after commit. The same script passed 5/11 on the prior implementation and 11/11 on `a403aab`. The 5,000-record observation includes serialization and replacement writes. It supports no speed claim.

Run `node .product/evaluations/import-staleness-v1/ui.mjs /path/to/dist` against the built candidate for the six two-tab acceptance checks. The first tab previews an old export, the second saves a sixth prompt and changes settings, then the first receives a stale preview result. A reviewed second Apply preserves the sixth prompt and settings. The probe also checks the safety copy and replacement reconfirmation.

[Recorded results](results.json) include separate independent UI/runtime, contract and partial-outcome observations. Independent acceptance used 14 UI/runtime cases, four contract cases, two partial-outcome cases and two transport mocks. The original baseline UI probe remains frozen and records the original successful-but-destructive import. Case totals for the added independent checks should not be presented as a common before/after completion rate.
