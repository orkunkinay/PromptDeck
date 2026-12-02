# Bounded output-buffer split supplement

Frozen before this supplemental execution. It is separate from the original eleven correctness cases and the fixed owner's dedicated timing window. Four distinct320KiB binary blobs each fit the old per-object1MiB capture bound, while their combined group exceeds1MiB. They contain NUL, invalid UTF-8 and newline bytes under ordinary batch-safe paths.

The healthy group must verify all four exact digests. A second run changes only the last expected digest and must fail that checksum without mutating ledger bytes or Git HEAD/status. The old checker sees four ordinary per-blob reads. The candidate's initial four-request batch must overflow its capture bound, then its bounded two-request splits must verify all checkpoints and still reject the wrong last digest.

A Git shim transparently invokes real Git and records request counts, exact stdout length and exit status before forwarding unchanged bytes. This correctness observer briefly captures the constructed1.25MiB group in its own child. It supports no claim about production process memory or wall-clock speed. Actual split behavior is evidenced by the initial4-request output exceeding the bound followed by at least two2-request outputs below it.

```sh
python3 .product/evaluations/ledger-batch-verification-v1/independent/split-group.py SOURCE FULL_REVISION NODE_EXECUTABLE /tmp/ledger-size-split.json
```

All fixture files and commits are disposable, use the configured owner identity and are removed. The real product ledger and Git repository are untouched. No UI, input-device, clipboard or external operation occurs.
