# Independent first-result audit

**Decision: inconclusive; the registered stop is correct.** Audited the first raw directory `/tmp/pd-062-measurement-rh1Ip4/first/` without a browser launch, rerun, product edit or threshold change. The recorded driver module hashes match frozen `dd39cfd69c2689fcad63ea9c365c2d693b152d31`; source is accepted `0b1cd03fb6bacf7c6b50772107e3e1b598e3f90f`. Four 100-row runs completed in registered order. No 5,000-row run exists and no large-library attribution is supported.

Independent arithmetic from the raw measurements:

| Quantity | Result |
| --- | ---: |
| Ordinary input-to-rows U1 / U2 | 22.800 / 2.200 ms |
| Ordinary mean | 12.500 ms |
| Ordinary absolute range | 20.600 ms |
| Ordinary relative range | 164.8% |
| Registered max(20 ms, 20% of mean) tolerance | 20.000 ms |
| Traced T1 / T2 | 2.100 / 2.400 ms |
| Trace difference from ordinary mean | −10.400 / −10.100 ms |
| Relative trace difference | −83.2% / −80.8% |

The ordinary range fails the declared tolerance. Traces individually pass its absolute floor while exceeding the relative 20% flag. This is not evidence that tracing speeds up the product or that overhead is small. The stop before 5,000 rows follows the frozen calibration rule; do not discard U1 or repeat until favorable.

All four complete rendered-command arrays equal their expected arrays; their hashes match the frozen 100-row oracle. Standalone run JSON equals the corresponding summary record. Input capture/current values are the broad query with untrusted events; count, order, editor preservation, read-only runtime, guards and page/network checks pass. Each trace has exactly one input/rows/two-raf marker on the same renderer thread in increasing order. Raw trace windows are 2.121/2.286 ms primary and 9.204/11.628 ms combined; small differences from performance.now readings reflect the recorded clocks/precision and do not change the decision.

Raw trace SHA-256 and byte counts independently match the receipts:

| Trace | Bytes | SHA-256 |
| --- | ---: | --- |
| 100-T1 | 11,169 | `4ddfbe0c0ec297e5541dcc830962242d11bb4969df9ff33b01cc5ae165591e10` |
| 100-T2 | 11,658 | `7bc7c2abba6f40d5662575cb1e2e25c27cd5b6b159f426e2c4c9a0766d240527` |

Both traces report completion without data loss or excluded chunks. Total 22,827 trace bytes, four fresh runs, two traces and 4,559.877 ms reported wall time remain within caps. Every run records browserClosed; final browser/server closure is true with no server errors. These are the recorded cleanup receipts, not a fresh OS process census. No later browser interaction was performed to audit them.

Attribution independently fails uncertainty gates as well. Other occupies 99.56%/99.73% of primary covered work and 43.73%/43.02% of combined covered work, above the registered 20%. Main unknown names include v8.callFunction, v8.newInstance and Layerize. Combined uncovered time is 25.32%/42.97%; the latter also exceeds 30%. Arithmetic validity does not make these category shares substantively conclusive. Reclassifying observed names after seeing results would require a new versioned methodology experiment while preserving these original outcomes.

The first ordinary sample records 13.2 ms inside the O(1) observer scan window, versus reported zero in the other three. This interval can include instrumentation or scheduling and does not isolate a cause. Retain it as an unresolved anomaly rather than subtracting it retrospectively. The raw evidence establishes observer operation and a safe bounded stop, not reliable performance attribution, a React/DOM bottleneck, product improvement, or justification for reviving rejected experiments 011/014. Exact commit time, row-only scripting, compositor presentation, real-user latency and all 5,000-row behavior remain unmeasured.
