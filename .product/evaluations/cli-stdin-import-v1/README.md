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

## First accepted baseline

Exact`a0da74e41222fca6eca9eb7d349731a0471251d0`, `/tmp/promptdeck-053-baseline-jdoVGI`, matched bundle SHA256`46adafbc1421c0e977d1486393ef63bd9fd8d8084c42441a93518a6c157cff95`: **1/7 groups,20/29 predicates**. First unchanged run, no retries or observer repair. Both actual producers finish0 and emit complete valid backup bytes. Stdin consumers return1 with missing-file usage, so apply/reuse and preview summary are unavailable. Missing preview destination stays absent, source stays exact. Malformed/empty/invalid inputs do not reach validation (generic usage fails that predicate), but existing bytes/entries stay exact. Conflicting source returns1 from missing filename, fails explicit stdin-selection error, leaves storage exact. All ordinary file/literal-/./- imports pass with exact entire records/settings and alias content, proving the fixture and read/import observers. Full raw and compact receipts preserved. All bounded children settled and owned root removal verified, no GUI, input devices or clipboard.

## First candidate

Exact`9f6857902816203568b093e9410bf0f48c5f42e4`, `/tmp/promptdeck-053-candidate-Isx3QC`, matched CLI SHA256`6727b92175a4a933524194aa896bb5e880fbe71f52ee94d24da03401d784e0f6`: **7/7 groups,29/29 predicates**, baseline1/7,20/29. First unchanged run, runner/scenario/source-fixture hashes identical to baseline, no retries or observer repairs. Both direct pipes finish producer0/consumer0, with complete2366-byte backup receipts. Apply preserves complete records including Unicode/CRLF/history/settings and exact alias reuse, source unchanged, without intermediary backup. Stdin dry-run reports exact counts and leaves parent absent. Malformed/empty/invalid payloads produce validation errors and preserve existing bytes/entries. Filename+stdin is rejected explicitly before file lookup. Ordinary/literal-/./- controls retain exact semantics. First raw receipts and compact provenance retained alongside baseline. All bounded children settled and owned root removal verified. No UI, terminal input, clipboard or global input. These synthetic checks establish transfer behavior, not adoption, demand or terminal UX.

## Final candidate

Exact`07a5d7599f6fe69957bd03258e38a022f7209528`, `/tmp/promptdeck-053-final-xGJ8LM`, matched CLI SHA256`1efaeb69f2de2105db715d03409e58a69b86cbfe5f9c501ced5bc4b2d4540bcf`: unchanged fixed **7/7 groups,29/29 predicates**. Runner/scenario/source-fixture hashes match baseline and first candidate. This separately requested final revision replay preserves original first proof and full final raw/compact receipts. Actual pipes, exact records/history/settings/alias, missing dry-run, validation errors, source conflict precedence and literal-file compatibility remain passing. No observer changes or retries. All bounded children settled and owned assets removed; no terminal input, UI, clipboard or global input.
