# Manager fixture preflight v1

Prepared for O82. Only syntax checks have run. Neither the offline preflight nor a corrected browser journey has executed; both require coordinator review and release.

The original O81 setup rejection remains [unscored raw evidence](../saved-draft-navigation-discovery-v1/first-raw.json). Its runner at `af193d2` has SHA-256 `555c5566bb61fe0b6443a4ef2c82d0afcdec322e917fe9c1fe4425c4d4a9dabc`. Recover its bytes through `git show af193d2:.product/evaluations/saved-draft-navigation-discovery-v1/run.mjs`; never overwrite the historical raw output. The active runner now imports one [pure fixture builder](fixtures.mjs). Only required version `changelog` and `createdBy` are added. Scenario bytes, identities, order, title normalization checks, draft gestures, navigation controls, guard routes, timing caps and cleanup remain unchanged. Its report records both the old runner hash and the current fixture/observer hashes.

## Offline contract check

After release, run:

```sh
node .product/evaluations/manager-fixture-preflight-v1/preflight.mjs SOURCE NEW_JSON
```

`SOURCE` must contain the exact O76 source and built package at `8e145e9f0dad71d3bc6882f2d78aa9e435d81a50`. The script verifies the known source/background-package hashes, options hash from the preserved raw, and every bundled source input against that Git revision. It uses the existing esbuild dependency. Only `promptRepository` and `settingsService` are replaced, by inert recorders. An isolated CJS VM supplies inert listener registration APIs; no installation or runtime event is delivered. Neither a browser, real storage, network nor clipboard is provided to that VM.

The exact original rejected request is recovered from the preserved raw. Removing the two newly added fields from the generated fixtures must reproduce it exactly. Four actual exported `handleMessage` calls then check:

- Original request: identical validation error, zero persistence/settings delegates.
- Corrected request: success and exactly one `replaceAll` call with the exact two generated prompts.
- Only `changelog` omitted from one version: identical error, zero delegates.
- Only `createdBy` omitted from one version: identical error, zero delegates.

No copied validator determines acceptance. The source's own exported handler does. Output includes hashes of raw, scenarios, fixture generator, requests, actual source inputs, offline bundle and current browser observer. Report output is exclusively reserved, mode 0600 and capped at 4 MiB. The preflight has a 90-second wall cap and stops its owned esbuild service. It writes only its new evidence output, not product state.

## Browser release after a complete preflight

Stop on any preflight fault. Preserve that first report and do not launch a browser. Only after all four controls pass and independent review authorizes it, invoke the existing observer with a separate new output path:

```sh
node .product/evaluations/saved-draft-navigation-discovery-v1/run.mjs SOURCE REVISION OPTIONS_SHA EXECUTABLE_SHA NEW_JSON
```

Use the same pinned package and executable as O81, and verify the observer/generator/fixture hashes match the successful offline receipt before release. The observer retains its original 90-second, 4 MiB, explicit headless, fresh-profile, guarded-device/network and cleanup conditions. One corrected journey is authorized by that release; a first setup mismatch stops it. Offline acceptance establishes fixture validity only. Actual persistence and navigation conclusions require the real browser receipt.
