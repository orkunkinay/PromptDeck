# Fixed ledger verification results

The fixed gates pass for candidate `930d5a8bf45507f2e1d00ca420a16c0eb21fac15`. Both the [existing checker](baseline.json) and the [candidate](candidate.json) pass all **18/18** correctness cases and mutation controls. The exact committed healthy ledger contains 552 checkpoints from `cc6e22e788dba1e861966a5179aee0a105c4b2ca`. Checker source bytes are verified against each declared revision before execution. [Artifact verification](verification.json)

Four dedicated paired samples reduced median complete-check wall time from **2.892 seconds to 0.221 seconds**, an observed **92.36%** reduction. This exceeds the predeclared 50% gate. All eight timed checks succeeded and both isolated ledger copies stayed byte-exact. The coordinator confirmed other evaluation/build lanes were quiet before the first sample and held additional tool reads and commits until the slot was released. The original two-sample Python scratch observation is separate. [Full paired timings](performance.json)

| Pair | Actual order | Existing seconds | Candidate seconds |
| --- | --- | ---: | ---: |
| 1 | Existing then candidate | 3.297 | 0.221 |
| 2 | Candidate then existing | 2.807 | 0.209 |
| 3 | Existing then candidate | 2.684 | 0.223 |
| 4 | Candidate then existing | 2.977 | 0.220 |

Darwin `/usr/bin/time -l` reported maximum resident set sizes of 63.3–67.0 MB for the existing command and 70.8–71.9 MB for the candidate, in decimal bytes. The medians were 65,822,720 and 71,761,920 bytes, respectively. The candidate therefore showed roughly 5.9 MB more peak resident memory in these samples while completing faster. These are the utility's per-run observed maxima, not a measurement of total RSI memory or a proof of asymptotic capture bounds. The source's bounded-buffer behavior and independent malformed-response controls remain separate review requirements.

Correctness includes the committed binary NUL/newline/non-UTF-8 payload at a spaced path, repeated references with a later distinct wrong expected digest, working-copy drift, valid empty/resumable records, and phase, decision, revision, missing-evidence and checksum rejection. Every check preserves ledger and evidence bytes, index bytes, all refs and HEAD. Open/start/committed advance/close work in the fixture repository. Wrong-phase and occupied-lock failures preserve its state. No working-copy evidence substitutes for historical bytes.

The historical fixture was strengthened before candidate evaluation to own its refs and index while reading existing objects through Git alternates. The first successful baseline and original observer remain preserved. This prevents unrelated upstream commits from affecting the no-mutation assertion. The final fixed fixture and all 18 criteria were identical for baseline and candidate. The same final runner supplies the timing samples.

The dedicated window controls cooperating task work, while unrelated machine activity and filesystem cache state remain outside the harness. End-of-run load averages were approximately 4.9, 4.9 and 5.8. Four pairs on one Darwin host support this command-level acceptance gate and do not measure full-session speed, human product outcomes, other platforms or monetary savings. No source archival specialization was adopted. Exact token and dollar figures were unavailable.

All child commands exited. The isolated healthy roots, synthetic mutation repository and standalone baseline source copy were removed. The real repository ledger, index and refs were untouched by the probes. Only Git and temporary files were used, with no UI, windows or input devices. Product management and independent evaluation own final acceptance beyond these fixed results.
