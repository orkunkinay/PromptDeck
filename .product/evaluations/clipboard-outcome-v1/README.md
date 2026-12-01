# Clipboard outcome

Run `node .product/evaluations/clipboard-outcome-v1/run.mjs <extension-dist> <source-revision>`
with a production extension build and Playwright Chromium. A disposable
profile exercises explicit copy and fallback after a host veto. Each action
is tested against unavailable, denied and successful clipboard writes. The
mock targets only the extension's isolated execution context. No system
clipboard operation is performed.

The baseline passed both allowed controls. Four failure cases either claimed
success without a write or surfaced an unhandled rejection. The probe keeps the
same draft and retries after synthetic permission recovery. [Baseline](baseline.json)
