# 078. Validate large-library timing with optional provenance unavailable

The first O77 observer stopped before seeding or recording a timing because Chromium with the existing launch configuration withheld optional `Browser.getBrowserCommandLine` metadata. The owned profile closed in about 5.7 seconds. The prior run and its cap remain closed as inconclusive. [Original attempt](077-manager-task-starvation.md) · [First fault](../evaluations/manager-task-starvation-v1/first-receipt.md)

The separately versioned observer `fe525e8` records the known restriction as unavailable and keeps configured arguments distinct from actual independently observable data. Exact package hashes, actual Chromium version, page visibility and clipboard isolation remain checked. Unexpected command-line observation errors still stop. No browser flag or product code changes. [Observer revision](../evaluations/manager-task-starvation-v1/observer-v2-correction.md)

Run the corrected observer once with its own original four-profile and 90-second limit. Preserve order 100, 5,000, 5,000, 100, the same accepted O76 package and fixture, the actual trusted zero-to-broad query, the idle gates, whole overlapping callback gap and exact result identity checks. Keep the established 3-second operation and 1 MiB raw bounds. The observer method succeeds if it collects valid timing and provenance without requiring the unavailable optional metadata. If a required gate fails, retain the first evidence and stop this trial. No extra favorable replay is part of this design.

For the product question, report the two large observations as a repeatable synthetic task delay only when both exceed 100 ms and twice the maximum valid small-case gap. Treat count-ready, full row identity and observed gap overlap as separate facts. A positive result prioritises a later scoped candidate and independent interaction holdouts. An invalid or negative result defers scheduling work. It supplies no human latency or CPU attribution claim. [Original measurement and decision rules](077-manager-task-starvation.md)

## First measured-attempt setup result

The revised observer passed the optional provenance boundary, seeded the 100-record profile and reloaded the real manager with intact guards. It stopped before idle sampling or input because the manager's initial selected saved fixture was `synthetic-00099`, while its observer assumed the first record in alphabetical search order, `synthetic-00000`. The product's initial selection and the later search ranking are different observations. The trial retained its first receipt and left the remaining three profiles unstarted. [Setup receipt](../evaluations/manager-task-starvation-v1/calibrated-first/receipt.md)

The separate [next evaluation trial](079-task-gap-selection-calibration.md) fixes the prep gesture. The performance question remains open after this observer validation attempt.
