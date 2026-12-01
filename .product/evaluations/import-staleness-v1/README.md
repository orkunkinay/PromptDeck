# Concurrent backup import baseline

Run `node .product/evaluations/import-staleness-v1/reproduce-baseline.mjs ./dist` from the repository with built extension and Playwright Chromium. The probe uses two options-manager tabs in one disposable profile. One previews the export of the five seed prompts. The other creates and saves a sixth synthetic prompt. The first tab sees the new prompt in its sidebar before applying the earlier preview with Merge safely.

The affected revision reported success and the saved sixth prompt disappeared from the library. Counts were five at preview, six immediately before Apply and five after Apply. This measures persisted prompts in a synthetic Chrome library. It does not measure the frequency of the user workflow. [Recorded observation](baseline.json)
