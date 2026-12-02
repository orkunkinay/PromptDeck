# Observer v2: optional command-line provenance

V1 source remains recoverable from frozen `d06e284`; first fault and raw receipt remain unchanged in `622debf`. That first execution stopped before seeding, guard preflight, idle calibration or timing because Chromium rejected optional `Browser.getBrowserCommandLine` without `--enable-automation`. It contains no measured sample.

V2 changes only that metadata boundary. The exact known CDP restriction is recorded as `commandLineProvenance.available:false`; configured launch arguments, real Chromium version and actual page visibility are retained. Configured arguments are not represented as the complete actual command line. A successful metadata call still records its result. Unexpected protocol errors still stop the observer. `observerVersion:2` identifies corrected receipts.

There is no new launch flag or permission. Case order, fixtures, timing windows, row/selected-record checks, idle/absolute/relative criteria, guardrails, caps and cleanup remain unchanged. Protocol and probe arithmetic are unchanged. This is an observer correction before a separately released first measured run, not a retry of a failed performance sample. Preparation validates syntax and existing offline arithmetic only; no browser has been launched for v2.

The current `run.mjs` is v2. Recover v1 with `git show d06e284:.product/evaluations/manager-task-starvation-v1/run.mjs`. Do not overwrite `first/`; any approved v2 execution must use a new output directory and preserve its first outcome.
