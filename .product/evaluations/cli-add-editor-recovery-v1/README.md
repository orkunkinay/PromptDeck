# Rejected CLI Add draft recovery v1

Frozen procedure for [049](../../experiments/049-rejected-cli-add-draft-recovery.md). Six actual packaged-CLI cases cover preexisting and concurrent command collisions, ordinary and first-use success, editor cancellation and unchanged input. Preparation syntax-checks only. Baseline launch waits for the approved exact comparator path.

```sh
node .product/evaluations/cli-add-editor-recovery-v1/run.mjs SOURCE FULL_REVISION /tmp/add-recovery.json
```

`EDITOR` is explicitly assigned to the committed non-GUI Node script, `VISUAL` cleared, and `TMPDIR` points inside each owned synthetic case. The script records one editor opening, writes valid title/alias/tags/description and an exact Unicode/CRLF/no-final-newline body, then waits. The concurrent case runs a second actual packaged CLI Add after that authored document exists and before script release. No user editor or external editor configuration is used.

Rejected creation must return nonzero with the existing collision explanation, report the original managed document path exactly once with recovery guidance, retain its complete bytes at mode 0600 in its private 0700 directory, preserve exact full-library bytes and keep the saved owner reusable. The body and authored metadata must not appear in feedback. The observer's own payload oracle is recorded separately from CLI logs. One editor opening and zero Added acknowledgements guard against automatic reopen or false success. Existing saved settings/history/aliases are included in the full-byte comparison.

Success saves one exact intended v1 and metadata, retains earlier saved records and cleans the editor document/directory. First-use Add must not write the library while the script is open. Cancel and unchanged input keep their existing status/abort feedback, preserve full saved bytes, create no record and clean temporary files. The original six predicates remain explicit and independent failure/recovery holdouts can challenge alias/parse failures and a deliberate later action separately.

Source/package/observer/editor/scenario hashes identify each run. The full saved library, exact document text, path, post-exit permissions, editor-open records, return status/output and subsequent reuse are retained. All directly spawned CLI children and synthetic files are removed in `finally`. There is no desktop host, UI, input, focus, keyboard, mouse, clipboard, product implementation, ledger update or push. Platform permission breadth, user frequency and recovery from a user's editor buffer remain unmeasured.
