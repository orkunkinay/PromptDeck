# Corrected observer first attempt: selected-record stop

The unchanged v2 observer frozen in `fe525e8` executed exactly once under the S40/O78 release, against accepted O76 `8e145e9f0dad71d3bc6882f2d78aa9e435d81a50`. The earlier v1 fault remains unchanged in `first/`. [Complete v2 first raw receipt](results.json), SHA-256 `6c6aa3a9d3b56cbd10f63d31e83eb346bd8c1eebae75a38da3519d534d016995`,8294bytes.

The first100-row arm stopped at `Selected saved fixture mismatch before measurement`. Actual manager selection was `Synthetic prompt 00099`, command input `synthetic-00099`, body SHA-256 `da1fb96d6e8783e807d9460b5a05ae0edbf83dd415043a2b512cdbfbd800e86f`. The observer assumed the independently title-sorted first fixture,00000, would be selected after real runtime replacement and reload. This records an invalid setup assumption; it is not evidence that the product selected a nonexistent or corrupted record. The receipt does not contain a complete post-seed store snapshot, so do not infer additional store details.

| Arm | Outcome |
| --- | --- |
| First100 | Seed/reload/zero-search completed; selected-record precondition failed before idle probe |
| First5000 | Not started |
| Second5000 | Not started |
| Final100 | Not started |

No pre/post idle sample, broad-query measured input, operation gap or two-frame mark exists. There is no task-responsiveness conclusion, CPU/memory attribution or product improvement claim. The known optional command-line restriction was recorded as unavailable while configured launch arguments and actual Chromium149.0.7827.55 were retained. Main-world clipboard API/copy/cut denial preflights and the initial paste denial preflight passed; the reloaded main guard preflight also passed. No page errors or blocked HTTP(S) requests were recorded. This does not claim measured-operation guard checks that were never reached.

Recorded elapsed wall time1671.52025ms; raw size below1MiB. The one owned browser/profile closed and was removed according to cleanup receipts. No desktop, devices, native input/focus, existing profile or actual clipboard action. No rerun, source/protocol/threshold correction or product/ledger change followed this invalid harvester step. Any later observer correction requires separate review/freeze/release and must preserve both first faults and the original criteria.
