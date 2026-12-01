# Saved browser exports v1

Synthetic actual Chromium download contract, additive to the unchanged saved-export discovery. No baseline/candidate outcome is claimed until the runner executes. Browser launch is coordinated with other experiments.

```sh
node .product/evaluations/saved-export-v1/run.mjs /absolute/isolated/dist FULL_REVISION /absolute/isolated/bin/promptdeck.mjs /tmp/saved-export-v1.json
```

Build the tracked browser and CLI normally from the exact same isolated source revision. The runner imports `playwright-core` from the repository's installed dependencies, uses a disposable extension profile, seeds synthetic records through runtime messages and clicks real manager actions. It records real download bytes as UTF-8 text plus SHA-256 and filename. Every downloaded JSON backup goes through a real CLI import/reexport with a temporary library; neither the clipboard nor a user library is touched. JSON comparisons ignore only the export-time envelope timestamp by comparing `data`; prompt fields/history and settings must match exactly. Markdown expected bytes reproduce the frozen existing format, not candidate helpers.

The fixed 12 scenarios have multiple explicit checks. Pair cases check both download formats, persisted state, draft retention and CLI reimport. Failed-read/race cases wrap `chrome.runtime.sendMessage` in the page only: one armed request may fail or be held before dispatch. All other native runtime calls continue unchanged. A pending read must actually be observed for injected cases to pass; a synchronous draft export cannot pass by ignoring the fault. Missing-ID checks delete before releasing the read. Selection-change checks retain and export the clicked ID A even while B is active. This is not a storage transaction guarantee after a read finishes.

The orphan control removes A while A has a local dirty body and checks JSON contains only saved B, with no Markdown action. The narrow control uses a focused backup button and Enter at 390px width. It does not claim screen-reader usability or latency. Exact Save timing is observed through persisted text before export, not a generic success toast. Fresh settings are modified in the isolated worker without waiting for a manager refresh in the external-save case; this catches stale state without adopting drafts.

Keep original discovery files and all raw outcomes. A runner infrastructure failure is not a product failure. No timing, real-user satisfaction, adoption or universal concurrency claim follows from these synthetic cases.
