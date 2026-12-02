# Independent bounded large-evidence verification

Nine offline correctness holdouts for [066](../../../experiments/066-ledger-evidence-size.md), frozen before any selected checker run. Each run copies the chosen exact checker into one disposable Git repository. The real ledger, main Git state, checker implementation and resource-measurement window are untouched.

```sh
python3 .product/evaluations/ledger-large-evidence-v1/independent/run.py SOURCE FULL_REVISION NODE_EXECUTABLE OUTPUT_JSON
```

The deterministic 2,097,169-byte binary payload contains NUL, invalid UTF-8, CRLF and header-like bytes. It is committed under an ordinary path and a path containing Unicode, tab and newline. Actual open/start/advance must record the committed revision and exact SHA-256 for the unusual path. A historical mixed small/large group must verify original bytes after both HEAD and uncommitted copies change. A repeated reference with a wrong second digest must reject.

A separately committed 4 MiB plus one-byte blob must reject on both advance and historical check with actionable size/resource guidance. Failed advances must preserve exact state, HEAD and Git status, remove their owned lock/scratch files, and leave the committed evidence available. A foreign lock with distinct bytes must be rejected and retained exactly.

The owned Git shim intercepts only scalar blob reads and delegates all other Git operations to the real executable. It records actual argv, PID, valid payload size/hash and output mode. One fault emits the complete valid binary evidence and exits 7. A second emits at most 4 MiB plus one byte, recording any broken pipe. A third emits a 4 KiB prefix and stalls for ten seconds. The checker must reject and close its child within its declared five-second fallback deadline, before the separate eight-second observer ceiling. Raw monotonic durations are timeout receipts, never matched performance samples.

These advance faults verify the actual write-lock lifecycle and state preservation. Child process state is inspected through a private PID receipt after completion. A zombie is recorded as non-running, separately from a reaped PID. If the observer must kill a timed-out owned process group, that case fails. After recording the retained-lock fault it may remove only the lock containing that killed fixture process's exact PID, so a subsequent independent foreign-lock control can run. It never performs that recovery on a real repository.

All fixture commits use the repository owner's existing configured identity through command-local environment fields. Nothing is pushed. Child payloads and support limits are finite. The longest planned fault is one bounded timeout, and the fixture evidence is a few MiB. Existing O50 integrity and split-group tests remain unchanged and separately required. The coordinator owns the dedicated alternating wall-time/memory measurements and final decision.

Preparation performs syntax checks only. All directly spawned process groups and temporary repositories must close in failure and success paths. Original faults remain raw evidence. No desktop, native UI, physical input, clipboard, network or user-library access occurs.

Before any launch, the fixture also freezes cleanup for a checker that exits while its recorded shim is still running. That remains a failed child-closure predicate. Only the exact owned shim PID is then terminated and its final process state is recorded, so testing a faulty implementation cannot leave the intentional sleeper alive. This observer cleanup never upgrades a failed checker result.
