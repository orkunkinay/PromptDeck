# Independent CLI library target evaluation

Distinct fixed actual packaged-CLI holdouts for [058](../../../experiments/058-cli-library-target-validation.md). This review uses backup Replace as its alternative destructive command, with separate fallback, explicit A/B, literal dash-prefixed and incoming libraries. The fixture and all fourteen scenarios are frozen before the first candidate. No source implementation is changed.

```sh
node .product/evaluations/cli-library-target-v1/independent/run.mjs PACKAGED_CLI REVISION OUTPUT_JSON
```

Four malformed-target commands cover valid-backup import with a trailing missing target or explicit empty target, doctor with an earlier valid target followed by a malformed final target, and exact print with an explicit empty target. They require actionable nonzero rejection, no success output, exact saved namespace, no access to the fallback or other explicit libraries, and no read of the backup source. A fifth malformed import holds an owned private stdin pipe open. It must exit without requesting that stream or reading/writing fallback storage.

The private-pipe observer records a real `readFileSync(0)` request before forwarding. If the malformed baseline requests it, the controller records that violation and terminates only that owned blocked child without sending any payload. This is a negative observation of the no-read boundary. It is not a reported responsive exit by the product. The valid private-pipe import control waits for the same read receipt and then sends the complete actual backup bytes once. This checks that a zero-read invalid result cannot be explained by a disconnected observer.

Nearest legitimate controls import the same valid backup into an explicitly selected library or the intentionally omitted environment fallback. Only the chosen library may change, the incoming body must be exact, and the replaced prior owned record must disappear. Other controls retain repeated-valid last selection, final valid target after an earlier missing or empty occurrence, equals-form literal `--selected-file`, help with malformed library syntax and version with an empty library syntax. Doctor verifies the actual selected path and read namespace. Help/version must avoid any observed library/source access or mutation.

The preload observes only owned namespaces and the private stream. It forwards filesystem methods, preserving `realpathSync.native`, and logs path roles/operation names without payload contents. The controller compares complete owned directory entries and file bytes separately. Source backup bytes must remain exact in every case. Normal CLI fixture initialization and export happen before the observed command. No native UI, physical input, shell editor, actual clipboard command, browser or user library is used.

Full immutable raw records are compressed beside the summary, with decoded/compressed SHA-256. Raw includes before/after namespace bytes, real exit receipts, access events and private-input byte counts. Summary counts require every named predicate. Incomplete observer failures remain diagnostics and cannot become a complete score. Every directly spawned child and owned fixture directory is closed/removed in `finally`. Token cost and human behavior are unmeasured.
