# Saved browser exports v1

Synthetic actual Chromium download contract, additive to the unchanged saved-export discovery. Browser launch is coordinated with other experiments.

```sh
node .product/evaluations/saved-export-v1/run.mjs /absolute/isolated/dist FULL_REVISION /absolute/isolated/bin/promptdeck.mjs /tmp/saved-export-v1.json
```

Build the tracked browser and CLI normally from the exact same isolated source revision. The runner imports `playwright-core` from the repository's installed dependencies, uses a disposable extension profile, seeds synthetic records through runtime messages and clicks real manager actions. It records real download bytes as UTF-8 text plus SHA-256 and filename. Every downloaded JSON backup goes through a real CLI import/reexport with a temporary library; neither the clipboard nor a user library is touched. JSON comparisons ignore only the export-time envelope timestamp by comparing `data`; prompt fields/history and settings must match exactly. Markdown expected bytes reproduce the frozen existing format, not candidate helpers.

The fixed 12 scenarios have multiple explicit checks. Pair cases check both download formats, persisted state, draft retention and CLI reimport. Failed-read/race cases wrap `chrome.runtime.sendMessage` in the page only: one armed request may fail or be held before dispatch. All other native runtime calls continue unchanged. A pending read must actually be observed for injected cases to pass; a synchronous draft export cannot pass by ignoring the fault. Missing-ID checks delete before releasing the read. Selection-change checks retain and export the clicked ID A even while B is active. This is not a storage transaction guarantee after a read finishes.

The orphan control removes A while A has a local dirty body and checks JSON contains only saved B, with no Markdown action. The narrow control uses a focused backup button and Enter at 390px width. It does not claim screen-reader usability or latency. Exact Save timing is observed through persisted text before export, not a generic success toast. Fresh settings are modified in the isolated worker without waiting for a manager refresh in the external-save case; this catches stale state without adopting drafts.

Keep original discovery files and all raw outcomes. A runner infrastructure failure is not a product failure. No timing, real-user satisfaction, adoption or universal concurrency claim follows from these synthetic cases.

## Frozen baseline

Audited 029 source `da4fd043d63e500b324885ea39b074a67d937b99`, normally built dist and CLI at `/tmp/promptdeck-029-final-VD0XyO`, Chromium `149.0.7827.55`. [Baseline](baseline.json): **5/12 scenarios, 52/69 individual checks**. The count is a contract summary, not an estimate of user success.

Clean, acknowledged Save, external saved refresh with local draft, orphan exclusion and narrow keyboard controls pass. The two draft cases reproduce saved-history/default/label leakage in actual JSON/Markdown files. Every downloaded JSON in the seven ordinary export scenarios imports/reexports through the actual tracked CLI with exact data/history. This includes faithfully preserving a bad browser export: CLI compatibility does not repair omitted versions. Editor fields and persisted state stay unchanged across the final baseline exports.

The three read-error and two delayed-target cases fail the new contract because current export never reads authoritative storage at activation: no fault/hold interception is observed, and the synchronous export already downloads a file. This does not establish a native storage-read error or an existing asynchronous target race; those are predeclared candidate guardrails. A clean synchronous Markdown export does retain clicked A, but cannot satisfy the new saved-read boundary. The temporary transport preflight passes all four controls: error/held-native-dispatch × callback/Promise. Callback errors invoke the provided callback once asynchronously; held callback calls forward to the bound native API on release.

Baseline SHA-256 `d507bc9ade39bced7af8fd3521f2ec8a83224f1ff4f1a537de9dc6d7980292aa`; scenario `a573eab0d3283fd721fb04cd9503891e873543f23bbf2190739e21ff5de2dde2`; runner `d0a539aa1066c36f708590306a2f73c29561b3975955ae74d1f870f77d7e4d70`. Exact CLI/manifest hashes and raw file hashes are in the result.

## Driver corrections before freeze

Preserved [first setup error](first-attempt-infrastructure.json), [narrow driver error](second-attempt-infrastructure.json), [first complete observation](initial-complete-observation.json), [second complete observation](second-complete-observation.json) and [pre-callback-repair observation](pre-callback-repair-observation.json). The setup driver initially attempted to send runtime requests from the worker to itself; it now uses the options page's captured original native sender. The 390px control now opens the existing Workspace & backups disclosure using Enter before focusing Export backup. Fixture storage invalidation is allowed to settle before fault arming. The snapshot waits until the deliberate default-version change has actually updated the body, avoiding attribution of that pending authoring effect to export. Before/after snapshots and per-scenario checkpoints now preserve those distinctions.

Review identified that production runtime transport uses callbacks; the earlier Promise-only injected error would not have delivered a callback. Both transport forms are now preserved and verified before scenario execution. These are driver repairs, with unchanged fixtures and acceptance criteria. The earlier complete observations are not the frozen candidate comparator. Six disposable browser launches were used (two infrastructure failures and four complete observations). All profiles were closed and removed in `finally`; no product edits, heavy suites, user library, OS clipboard or timing benchmark were used. Monetary cost and token accounting are unavailable to this runner.

## Accepted result

The baseline scores 5/12 scenarios and 52/69 assertions. Both evaluated
candidates score 12/12 and 69/69 with identical fixed drivers and fixtures.
Independent viewport checks detected offscreen errors in the first candidate.
Final source `72b6759` displays an export-specific alert while retaining the
editor draft and focus. [Final data](final.json) ·
[Integrated verification](final-verification.json) ·
[Experiment decision](../../experiments/031-saved-browser-exports.md)
