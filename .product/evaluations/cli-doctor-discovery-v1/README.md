# CLI doctor discovery v1

Synthetic actual packaged CLI observations at accepted `883616c783f598002c6c5a56e97c074710a6f166`, archived build `/tmp/promptdeck-050-product-baseline-jc7ZwM`. This is discovery, not a preregistered acceptance gate or real-user feedback. Full stdout, stderr, statuses, before/after file bytes and directory entries are in the compressed raw receipt. Compact receipt records hashes and bundle provenance.

Reproduce with an exact normally built archive:

```sh
node .product/evaluations/cli-doctor-discovery-v1/run.mjs SOURCE REVISION OUTPUT.json
```

The child uses absolute `process.execPath`, a fresh owned empty `PATH`, isolated HOME/TMPDIR and explicit synthetic library paths. Only `doctor` launches. No GUI, native editor, global input, clipboard command, real library or network access is involved. Every synchronous child settles; the runner deletes its owned root in `finally` after observations.

## Observed results

- Separate absent text and JSON commands both exit 0. Each creates the formerly absent parent, library and ownership namespace, containing five seeded prompts/five versions/five variants. JSON reports `libraryExists: false`; text reports `Library exists: no (created on first use)` even though the library exists after this diagnostic invocation. This is a reproducible diagnostic side effect and internally confusing timing, not demonstrated data loss.
- Malformed existing JSON, text and JSON modes, exits 1 with empty stdout and exact original file bytes. Stderr includes the effective library path and says it is not valid JSON. The proposed missing-path diagnosis problem is **not reproduced** for this input. There is no structured JSON error report.
- Healthy existing control in both formats exits 0 with exact whole-file bytes unchanged and correct five-row counts. Its fixture is the exact library created by the absent-text run, so the file observer demonstrably sees initialization.
- On this macOS host, `clipboardAvailable` remains true despite the child’s empty PATH. Accepted `src/core/clipboard.ts` returns a pbcopy command based on platform without probing presence, and availability merely tests non-null. This is source-supported capability-inference behavior, not a clipboard write test. Clipboard execution was unavailable through the child PATH and never requested.

## Interpretation and limits

The smallest evidence-backed opportunity is non-mutating, truthful first-use storage diagnosis, consistent with the already accepted non-mutating import preview. Do not bundle malformed-path recovery into that claim. Malformed file stays safe and its path is visible in stderr. Broader invalid schema, permissions, held writers, other operating systems and real clipboard capability were not measured. Positive controls do not establish every file attribute or cross-interface parity. No implementation or acceptance decision is included here.
