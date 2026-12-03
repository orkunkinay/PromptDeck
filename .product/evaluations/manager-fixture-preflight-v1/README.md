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

## Single calibrated headless discovery

Released corrected observer4a567eb ran once against accepted source8e145e9f0dad71d3bc6882f2d78aa9e435d81a50, options SHA16c3aa166a7d48a010d8a5f93778a52ea6fd74bc1a6d0c84237f376a81ad5c55 and executable SHAb1b9e2dd063115031f08eadc10ed381ca0fa05b2284baff8f721d87f5f0f61b7. [Exact raw](headless-first-dec03.json) and [compact receipt](headless-first-receipt.json) preserve all three cases, complete libraries and trusted DOM gesture evidence. Runtime fixture preflights pass in every case. The earlier O81 rejected setup remains separate and inconclusive; it is not replaced by this calibrated result.

| Synthetic case | Actual navigation | Dialogs | Mutation attempts after setup | Outcome |
| --- | --- | ---: | --- | --- |
| Dirty saved A | A→B→A,12 trusted events including2 clicks | 0 | None | All four authored fields disappear; original persisted title/body/aliases and default editor note return |
| Clean saved A | A→B→A,2 trusted clicks | 0 | None | Exact original values remain |
| Own completed Save | A→Save→B→A,13 trusted events including3 clicks | 0 | One PROMPTS_SAVE | Saved edited title/body/aliases survive; authored note is preserved in version history |

Dirty setup confirms visible Unsaved changes plus exact title O81 Alpha edited, body UNSAVED ALPHA TEXT followed by second line, aliases /alpha81,/edited81 and note Unsaved note81. The B snapshot proves active bare command o81-b and the selected B row. Returning A proves o81-a and the original O81 Alpha/PERSISTED ALPHA,/alpha81,Saved edit fields. The complete saved library is byte-structurally unchanged; no implicit save or mutation explains the loss. No discard dialog or recovery route is offered during these gestures.

The completed-Save control first verifies the real acknowledged saved title/body/aliases and authored changelog in version history. Its note editor resets to Saved edit after saving; that expected reset is not classified as lost history. All cases retain exactly two saved prompt IDs. All observed click/input/change events are trusted browser-local events and nonzero; no OS/global input method was used.

Each case records its context close event, successful close completion, zero remaining owned pages and removed fresh profile; final cleanup is complete and the90-second watchdog did not fire. Page errors, blocked requests and measured guarded clipboard calls are empty. The207,743-byte first raw is below the4MiB cap. No repeat, observer repair, product source change or main-ledger edit occurred in this run.

This supports a specific synthetic capture-loss opportunity in ordinary saved-record navigation, distinct from O25 same-record remote refresh, O29 deleted drafts and O33 unsaved new stages. It does not establish real-user frequency, satisfaction, retention or a preferred solution. A future product experiment should independently freeze dirty navigation intent, explicit cancellation/discard or preservation outcomes, clean navigation and acknowledged-Save controls before implementing any confirmation or draft-storage behavior.
