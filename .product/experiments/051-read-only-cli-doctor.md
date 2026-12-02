# 051. Keep CLI storage diagnosis observational

Accepted. The tested change is integrated in `6be0cf5baa753f7aa86b6f24b088fcdda7834443`.

## Evidence and hypothesis

On a missing configured destination, both actual `doctor` and `doctor --json` create the parent directory, write-ownership namespace and a five-prompt seed library, while reporting `libraryExists: false`. A healthy existing library remains exact. A malformed JSON file also remains exact and its error already includes the effective path. [Discovery](../evaluations/cli-doctor-discovery-v1/)

Use the existing observational file snapshot for storage diagnosis. Preserve the seed preview counts and report the absence consistently with the filesystem after the command completes. Keep healthy and malformed-file behavior compatible. This helps people checking which local library the CLI will use before initializing or importing data. Frequency remains unknown.

## Challenge

The normal first-use path can still seed a library when an actual operation needs it. The prior import preview established the distinction between planned seed counts and persisted data. Keep the text and JSON count contract usable while making the missing path status accurate. Clipboard availability prediction is a separate observation and remains outside this experiment. [Import preview experiment](047-read-only-import-preview.md)

## Criteria to freeze before implementation

1. Actual text and JSON diagnosis of absent explicit and configured destinations reports missing state and the effective path without creating files, directories or ownership artifacts. Keep planned seed counts and the machine-readable shape, and verify repeated diagnosis remains observational.
2. A healthy existing library with authored history and settings retains exact bytes, counts, schema and path. An existing malformed library keeps its exact bytes, nonzero status and actionable path error. A deliberate first-use command still creates the same intended seeded library when appropriate.
3. Run fixed and independent exact builds plus focused file-storage and packaging checks. Use disposable paths and a controlled child environment that leaves the OS clipboard and desktop input alone. No feature, migration or change to clipboard behavior is involved.

## Decision and learning

The fixed suite improved from **3/7 to 7/7**, and **20/28 to 28/28** checks. The independent suite improved from **1/3 to 3/3**, and **16/25 to 25/25** checks. Explicit and configured paths remain absent through repeated text and JSON diagnosis. The reported path, eight JSON fields, seed preview counts and schema stay compatible. Existing history and invalid-file diagnostics remain exact, and a deliberate first-use `list` still creates the five expected seeds. [Fixed evaluation](../evaluations/cli-doctor-observational-v1/candidate-first.json) [Independent review](../evaluations/cli-doctor-readonly-v1/independent/review.md)

The CLI uses the existing observational snapshot and describes initialization in the future tense. The integrated build matched the evaluated CLI byte for byte. **253** unit tests, **12** headless Chromium smoke tests, package validation and **7/7** import preview cases passed. Eight optional IndexedDB tests were skipped. The established body-memory search miss remains. Controlled child paths kept clipboard commands unavailable to these tests. [Integrated verification](../evaluations/cli-doctor-observational-v1/integrated-verification.json)
