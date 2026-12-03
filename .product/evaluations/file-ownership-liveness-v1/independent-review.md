# Independent review of the first file liveness diagnostic

The actual Git objects, five frozen observer hashes, accepted CLI digest and 38 archived CLI, core and shared source files match the release. The first raw is 42,810 bytes with SHA-256 `a9293f93eb2a625b7d117a1fc351b95954058ac90b2a10f0a4ce85c87607b385`. The captured stdout and the two unchanged historical O40 raw digests match their receipts. [First release](release.json) · [First observation](first-summary.json) · [Historical comparison](../cli-remove-target-scope-v1/regression/)

Both actual children captured both native directory entries. Each returned a successful native signal-zero result for the precise other child and claim after the parent released the barrier. Both show one native cleanup after return and no observer fault. Each command exited 1 with the normal busy message. Neither attempted replacement. The exact file bytes and nanosecond modification time were unchanged before retry, and both claims were gone. The two explicit uninstrumented retries exited 0, preserving the original record and settings and adding both exact bodies and versions.

The separate uncontended child exited 0 with one native committed rename whose payload matched saved bytes, zero peer probes and the exact expected records and settings. All five children settled and the owned directory was removed. The run took 322 ms. This is resource accounting for the diagnostic.

Accept the controlled method. The old O40 observations remain at 16/17. This diagnostic reaches the intended live-peer branch and shows the expected refusal and subsequent successful retries in the controlled schedule. It supplies no estimate of other interleavings, how often users encounter contention, process responsiveness or product performance.
