# Independent CLI content source evaluation

Twenty-one fixed actual subprocess holdouts for [060](../../../experiments/060-cli-content-source-validation.md), frozen before candidate inspection. The distinct existing prompt has metadata and two acknowledged versions. Most failure probes use `edit` against that record, so a falsely successful no-op and an unintended body update are observed separately.

```sh
node .product/evaluations/cli-content-source-v1/independent/run.mjs PACKAGED_CLI REVISION OUTPUT_JSON
```

Reject bare final `--content` or `--file`, a separated quoted bullet body reserved by the current argv grammar, a valid earlier content overridden by a missing final value, and missing source options combined with `--edit`. The latter uses an owned Node editor recorder and can safely expose an accidental route into external editing. Rejections require actionable nonzero output, no Added/Updated receipt, exact target/history/namespace, zero source reads and zero editor invocations. No candidate parser grammar is assumed beyond the registered criteria.

Two missing-source Add cases leave a private subprocess stdin pipe open. The observer records a real read request before forwarding. If a malformed baseline requests fd0, the controller terminates only that owned blocked child and sends zero payload. That receipt is a failed no-read result, never a claimed responsive product rejection. A legitimate explicit `--file -` edit positive control observes the same real read, then supplies its exact private body once.

Positive edit controls cover deliberate empty inline text, equals-form bullets, ordinary separated text, literal inline hyphen, ordinary file input, equals-form dash-prefixed file path, the explicit private stream, malformed earlier source superseded by a valid final source, valid dual-source conflict, and actual owned external editing. They require exact stored body and effective version, preserved authored metadata and unrelated record, and correct minor/new-version behavior. Omitted Edit retains the existing no-op behavior and exact namespace. Omitted Add reads an intentional implicit stdin body and creates exactly one intended record/version.

The editor recorder runs only as an owned terminal child through `EDITOR`/`VISUAL`. It edits a synthetic prompt file and records its invocation. `TMPDIR` points to the case's private scratch directory, so application draft files are also owned and can be checked/removed. No graphical application, physical input, window focus, actual clipboard, native editor or user configuration is involved. All library paths and fallback home locations are explicitly owned. The source files stay byte-identical.

The filesystem observer forwards native operations, preserves `realpathSync.native`, and records only owned library/input/scratch paths and fd0. Before/after namespace bytes and actual prompt/version payloads are captured independently of those operation receipts. Script, scenario and normal packaged CLI hashes identify the run. Full immutable raw is compressed beside the summary with decoded/compressed SHA-256. Each case requires all named checks. Any observer error remains incomplete evidence and is preserved before a correction.

All directly spawned processes/pipes, scratch drafts and fixture libraries close and are removed in `finally`. The suite reports synthetic correctness and operation outcomes. Human prevalence, shell command composition beyond the exact argument arrays, GUI editor behavior, other platforms, performance and adoption remain unmeasured.

The first independent baseline, exact accepted `641037ce14dac80709eac760b25c92ba755ff70f` and normal CLI SHA-256 `404adc3608c1700217235142e9ded0ce49b5b76948388cda844f6d9052b99d57`, completes **13/21** cases. All thirteen legitimate controls pass. Missing Edit sources return successful no-op receipts. Two missing-source `--edit` routes run the owned headless editor and commit changed authored content. The quoted bullet and final missing override also fail to reject.

Both malformed held-input Add cases record a real fd0 read request. On this run the platform's nonblocking private subprocess descriptor returned `EAGAIN` and the application exited before the controller needed to terminate it. That is retained as an attempted-input-read violation with zero bytes sent. It is not treated as actionable source validation or a timing result. The final access event log, which independently governs the no-source-read predicate, remains authoritative even if the controller polling flag did not observe the request before exit. The legitimate held Edit receives its actual private body and passes.

[Baseline summary](baseline.json), [complete compressed raw](baseline.raw.json.gz) and [provenance](baseline-provenance.json) preserve first-run results with no observer correction or retry. Every owned process and temporary namespace was closed and removed. Candidate evaluation is unstarted.

Exact candidate `265646c4cb7238c4e2e2278a62b46d45e4ddaf4e` passes **21/21 and 187/187 checks** using unchanged scripts and scenarios. Every malformed case exits naturally with status 1, zero observed input/editor access and exact saved namespace. All legitimate stream/file/empty/version/editor controls pass. [Independent review](independent-review.md) records the source-bound ordering, measured receipts and limits.
