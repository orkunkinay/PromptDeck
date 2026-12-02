# Healthy ledger cost holdout

Frozen before candidate checker implementation. The runner pins the same committed ledger bytes from `a4cbc30` in two disposable Git repositories. Historical objects are read through Git alternates. Each fixture owns its index and ref. The live ledger and its Git metadata stay outside the comparison.

```sh
node .product/evaluations/ledger-large-evidence-v1/performance/run.mjs BASELINE_REVISION CANDIDATE_REVISION OUTPUT dedicated
```

Use a dedicated window without competing browser or correctness probes. The six alternating matched pairs include subprocess wall time and `/usr/bin/time` peak RSS. Each sample checks the real exit/result and exact ledger, index and ref. Median wall time may grow by at most the larger of 20% or 35 ms. Median RSS may grow by at most 8 MiB. Keep original samples, including failed measurements. This measures ordinary ledger checking only. Individual large-evidence correctness, faults and resource limits use their separate frozen cases. [Preregistration](../../../experiments/066-ledger-evidence-size.md)
