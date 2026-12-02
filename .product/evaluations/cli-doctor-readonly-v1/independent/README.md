# Independent observational doctor checks

Three distinct frozen process scenarios for [051](../../../experiments/051-read-only-cli-doctor.md). The runner exercises explicit-path precedence, configured-home resolution, corrupted explicit input and deliberate subsequent initialization. It is frozen before a candidate is inspected. Baseline waits for the approved exact archive.

```sh
python3 .product/evaluations/cli-doctor-readonly-v1/independent/run.py SOURCE REVISION ABSOLUTE_NODE OUTPUT_JSON
```

Each case first builds a healthy separate file using actual CLI Add and a later versioned Edit. Actual JSON doctor must retain exact bytes/modification time and report the file's true prompt/version/variant/schema/trigger counts and existing path. The machine-readable key set stays exactly `libraryPath`, `libraryExists`, `promptCount`, `versionCount`, `variantCount`, `schemaVersion`, `settingsTrigger`, and `clipboardAvailable`.

The first case points `PROMPTDECK_LIBRARY` at that healthy file while an explicit `--library` selects a different absent nested path. The actual text and repeated JSON commands must report the explicit missing path, retain planned five-prompt/five-version/five-variant counts, and leave the absent parent and all directory entries unchanged. The conflicting environment file must remain exact. This distinguishes path selection from merely reading any accessible library.

The configured case unsets `PROMPTDECK_LIBRARY` and selects an absent `PROMPTDECK_HOME/library.json`, with a separate competing XDG directory configured. Repeated JSON and text diagnosis must create nothing. One deliberate actual `list --json` then initializes the same diagnosed destination, yielding five seeds. Existing diagnosis afterward reports true existence/counts and leaves its bytes/modification time exact. The first-use check does not artificially delete an unexpectedly initialized baseline file to make the test pass.

The malformed case explicitly selects invalid JSON over the healthy environment file. Both text and JSON commands must retain nonzero statuses, empty stdout and an actionable error containing the effective malformed path. Corrupt bytes, modification time, directory entries and the other healthy file stay exact. No new structured JSON error shape is invented.

All actual child commands use an absolute Node executable, ignored stdin and a fresh owned empty PATH. Library/home/XDG/TMPDIR values point only at synthetic owned paths. No HOME override, shell, UI, editor, global input, focus or clipboard command is used. The current platform's reported clipboard boolean is preserved as a field/type contract, without inferring that a clipboard operation succeeded. Every subprocess finishes under a bounded timeout and all owned filesystem paths are removed in `finally` after observation. Results record full receipts/file bytes/directory entries and runner/scenario/bundle hashes. A scenario passes only when every named predicate passes. These are independent synthetic process checks, with human use and other platforms unmeasured.

The approved baseline `883616c783f598002c6c5a56e97c074710a6f166`, packaged hash `e1df5449ea695132cf783446d2049ee3c85471c29cc5c35a03cd7accb92335f0`, passes **1/3** scenarios and **16/25** checks on the first run with no observer repair. [Full baseline](baseline.json) shows both absent destinations initialized by diagnosis, so subsequent diagnostics already report existence and the deliberate-first-use precondition is lost. Existing history/count/shape controls and the malformed explicit-path case pass, with all conflicting environment-file bytes exact. PATH stayed an owned empty directory; every Node executable path was absolute. All actual children finished and all owned filesystem paths were cleaned.
