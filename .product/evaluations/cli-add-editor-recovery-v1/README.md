# Rejected CLI Add draft recovery v1

Frozen procedure for [049](../../experiments/049-rejected-cli-add-draft-recovery.md). Six actual packaged-CLI cases cover preexisting and concurrent command collisions, ordinary and first-use success, editor cancellation and unchanged input. Preparation syntax-checks only. Baseline launch waits for the approved exact comparator path.

```sh
node .product/evaluations/cli-add-editor-recovery-v1/run.mjs SOURCE FULL_REVISION /tmp/add-recovery.json
```

`EDITOR` is explicitly assigned to the committed non-GUI Node script, `VISUAL` cleared, and `TMPDIR` points inside each owned synthetic case. The script records one editor opening, writes valid title/alias/tags/description and an exact Unicode/CRLF/no-final-newline body, then waits. The concurrent case runs a second actual packaged CLI Add after that authored document exists and before script release. No user editor or external editor configuration is used.

Rejected creation must return nonzero with the existing collision explanation, report the original managed document path exactly once with recovery guidance, retain its complete bytes at mode 0600 in its private 0700 directory, preserve exact full-library bytes and keep the saved owner reusable. The body and authored metadata must not appear in feedback. The observer's own payload oracle is recorded separately from CLI logs. One editor opening and zero Added acknowledgements guard against automatic reopen or false success. Existing saved settings/history/aliases are included in the full-byte comparison.

Success saves one exact intended v1 and metadata, retains earlier saved records and cleans the editor document/directory. First-use Add must not write the library while the script is open. Cancel and unchanged input keep their existing status/abort feedback, preserve full saved bytes, create no record and clean temporary files. The original six scenarios remain explicit and independent failure/recovery holdouts can challenge alias/parse failures and a deliberate later action separately.

Source/package/observer/editor/scenario hashes identify each run. The full saved library, exact document text, path, post-exit permissions, editor-open records, return status/output and subsequent reuse are retained. All directly spawned CLI children and synthetic files are removed in `finally`. There is no desktop host, UI, input, focus, keyboard, mouse, clipboard, product implementation, ledger update or push. Platform permission breadth, user frequency and recovery from a user's editor buffer remain unmeasured.

Exact accepted `cc633759c67d0a14fc393e6f6009c4146066514f` [baseline](baseline.json) completed the six scenarios without observer repair or retry, passing 4/6 and 52/60 checks. Its CLI SHA-256 is `f1c8cf2e770c421c553b7b4a9ab18f57c09382cf0e0116ba6eaa2e1d5b23366e`. Existing and concurrent command rejections preserve the full saved library and reusable owner but fail the four recovery requirements each. Their valid changed documents and directories disappear after exit, with no recoverable path.

Both success cases save exact v1 authoring and clean up. Cancel and unchanged input preserve the original outcome, saved bytes and cleanup. Every case opens the assigned script once and keeps authored text out of CLI feedback. Complete raw is in `baseline.raw.json.gz`, with compressed/decoded SHA-256 in the summary. All child processes and temporary assets closed. Fixed candidate and independent recovery evidence remain separate requirements.

Exact detached [candidate](candidate-first.json) `4978e6056d022b0802bb8840f67a00fe2d17de36` passed 6/6 and 60/60 in its first run, with normal CLI SHA-256 `e1df5449ea695132cf783446d2049ee3c85471c29cc5c35a03cd7accb92335f0`. Both collisions retained the original exact changed document at mode 0600 in its 0700 directory, reported its path once and preserved the complete saved library. The source document remains the only managed recovery artifact. Success, cancellation and unchanged-input cleanup all retain their previous results.

Observer, assigned editor and scenario hashes match the baseline. The full candidate payloads and post-exit permissions remain in `candidate-first.raw.json.gz`, with compressed/decoded SHA-256 in the summary. There was no observer repair or additional retry. After measuring the intended retained files, the runner removed its owned recovery directories along with the rest of its synthetic assets. Every child closed. No GUI or global input activity occurred. Independent failure/recovery evidence and product acceptance remain separate.
