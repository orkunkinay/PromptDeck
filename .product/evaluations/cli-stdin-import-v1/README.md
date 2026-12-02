# Explicit stdin backup import fixed v1

Frozen for experiment053 before any baseline/candidate run. Seven synthetic actual packaged CLI groups,29 fixed predicates. Static one-prompt fixture has Unicode/CRLF/default content, two history versions, alias, variant, nonzero usage and authored settings. Full imported records/settings must match; alias `print --exact` verifies actual reuse. No terminal input, apps, GUI, focus, global input or clipboard. Children use absolute Node with only an owned empty PATH, HOME and TMPDIR.

- Direct `export -` stdout→`import --stdin --mode replace` on separate libraries: producer valid backup/status0, consumer0, exact records/settings/alias/source bytes, no intermediary backup file. An independent producer stdout listener drains and records all bytes even if consumer exits early; stdin EPIPE is captured, not suppressed or treated as success.
- Same direct stream into missing-target JSON dry-run: correct one-new/two-version summary and absent parent/ownership namespace. Source remains exact.
- Malformed, empty and structurally invalid payloads separately: nonzero actionable validation error (not generic missing-source usage), empty stdout, exact existing library and directory entries.
- Filename plus `--stdin`: reject selection explicitly before attempting absent filename, unchanged saved library and entries.
- Positive compatibility controls use an ordinary file, literal`-`, and explicit`./-`, each receiving deliberately invalid unused stdin: imports/reuse exact, source backup files and original library exact. These backup files are created only after stream probes, so they cannot satisfy the no-intermediary transfer check.

```sh
node .product/evaluations/cli-stdin-import-v1/run.mjs SOURCE REVISION OUTPUT.json
```

`scenarios.json` fixes matrix and preview counts. Actual producer/consumer receipts, exact emitted UTF-8 and hex, source/bundle/fixture/runner hashes and full saved files are retained in raw output. All children are bounded15s, collected independently, and awaited through closure before owned assets are removed. Syntax-only preparation passes. Named exact comparator approved; no trial launched before this freeze. Tests measure script transfer and compatibility, not real-user demand or adoption. Input-size limits, terminal-stdin UX and other platforms remain separate. Preregistered malformed/empty input is delivered as pipe bytes; no input devices are involved.
