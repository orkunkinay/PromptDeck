# Validation workflow reuse v1

This controlled process comparison evaluates one proposed manual RSI validation order. It operates on tracked archives and existing dependencies. Product source remains untouched.

```sh
node .product/evaluations/workflow-reuse-v1/run.mjs "$PWD" 070a28f /tmp/workflow-pair.json control-first
```

The arguments are repository, revision, result path and order. Use candidate-first or control-first. Each arm gets a fresh directory extracted from the same in-memory Git archive and symlinks to the repository's existing root and VS Code dependencies. The result records the archive checksum, revision, Node version, full gate commands, exit statuses, elapsed process times, actual test counts, v1 outcomes and artifact checksums. It leaves its temporary source and logs available for diagnosis.

Both arms execute explicit root typecheck, full unit tests, standalone CLI packaging, VS Code typecheck/build, the unchanged v1 runner, package policy and E2E in that order. The control also executes npm run build after unit tests. The v1 runner already builds the production extension, so both package policy and E2E consume its final output. Package policy removes unused public files. Raw and prepared artifact inventories are compared separately.

The portable runner verifies that every tracked source input remains unchanged, then compares complete artifacts, modes and gate results. The v1 known search failure remains in the result. Actual native VS Code host suites and targeted behavior probes are separate surface evaluations; this comparison does not run them.

The exploratory candidate-first pair is [discovery.json](discovery.json). It found byte and outcome equivalence but the candidate took longer in this one observation. The omitted control build took 2.949 seconds. Other stage differences and cache order prevent a speed claim. The portable runner adds explicit arguments, a selectable order and source-input checksums to the discovery harness. Its heavy confirmatory run is pending under [experiment 026](../../experiments/026-validation-workflow-reuse.md).

The counterbalanced pair is complete. Both workflows kept the stated checks and
the same artifacts. The independent audit also rehashed the prepared files,
standalone CLI and VS Code outputs on disk. Run the independent script against
a fresh result while its temporary artifact directories still exist.

[Control-first run](counterbalanced.json) · [Independent audit](independent-audit.json)
