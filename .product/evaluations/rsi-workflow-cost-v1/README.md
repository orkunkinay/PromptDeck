# RSI evidence verification and archive cost observation

At committed revision `cc6e22e788dba1e861966a5179aee0a105c4b2ca`, the ledger had 46 complete iterations and 552 evidence checkpoints. Two bounded read-only observations found that the existing full check took 2.151 and 2.318 seconds. A scratch single-process Git batch read recovered every same revision/path and matched all 552 expected SHA-256 values in 0.067 and 0.085 seconds. The production checker and ledger were untouched. [Raw measurements and provenance](observation.json)

The mechanism is concrete. The existing checker starts one synchronous Git process for each checkpoint. There are 362 distinct revision/path references and 328 distinct blob objects in those 552 references. Its total checkpoint payload including repetitions is 9,783,404 bytes, with 6,556,322 distinct blob bytes. The batch sample keeps all repeated references and removes process-start overhead, without relying on deduplication. A simpler per-command cache could avoid 190 duplicate subprocesses, but that candidate was not measured.

| Observation | Sample 1 seconds | Sample 2 seconds | Output bytes |
| --- | ---: | ---: | ---: |
| Existing complete ledger check | 2.151 | 2.318 | Normal check acknowledgement |
| Scratch batch evidence recovery and hashing | 0.067 | 0.085 | 9,812,327 including Git frames |
| Full committed archive stream | 0.090 | 0.097 | 55,255,040 |
| Scoped archive stream | 0.025 | 0.029 | 5,990,400 |

The committed tree contained 1,181 blob entries and 54,278,151 payload bytes. Its `.product` tree accounted for 1,024 entries and 48,402,096 bytes. Excluding `.product` and `.agents` reduced archive stream bytes by about 89 percent, while saving roughly 65 milliseconds in these samples. Archive order was reversed on the second round. These streams were discarded without extraction or building. Build equivalence, runner availability and downstream copying costs were not tested. On this evidence, archive specialization adds workflow obligations for a small measured local wall-time benefit and has lower priority than verification subprocess cost.

The batch observation is evidence for a controlled checker experiment, not an accepted replacement. It hashes all healthy evidence, while the existing check additionally validates phase order, decisions and revision formatting. A production batch implementation would need to preserve those controls, handle missing objects, malformed frames and checksum failures, and manage its approximately 10 MB framed output without the default subprocess buffer limit. Reuse the existing historical corruption and recovery holdouts before adopting it. A small reference/digest cache is an alternative with less parser code and a smaller unmeasured benefit.

The machine's recorded load averages were approximately 7.2, 8.7 and 7.8 during ordinary concurrent work. There are two samples per condition, no CPU isolation, no inference about other machines and no end-to-end RSI speedup claim. Scratch batch follows the full checker, so filesystem cache warming also limits an exact speedup estimate. The large process-count reduction and repeated healthy hash equality justify a separate bounded experiment. Exact token consumption and monetary cost were unavailable.

Run `python3 .product/evaluations/rsi-workflow-cost-v1/observe.py` from the repository root to repeat at the then-current HEAD. It fixes that revision first, copies its exact committed script and ledger into an isolated temporary read-only snapshot linked to the repository's Git object database, and runs at most two samples per condition. It writes the result to `/tmp/pd-rsi-observation.json` and removes the snapshot. It does not change the live ledger, tracked source, Git objects or user files. The original measured observer is retained compressed with SHA-256 receipts; the reusable script was formatted and had an unreachable scratch expression removed after measurement, with executed logic intact.

No product change, benchmark relaxation, dependency, UI or background workload was introduced. This observation produced a prioritization decision and a reproducible next experiment, not a claim of improved product quality.
