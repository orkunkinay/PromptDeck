# 051. Keep CLI storage diagnosis observational

Discovery is complete. The fixed comparison and product trial are unstarted.

## Evidence and hypothesis

On a missing configured destination, both actual `doctor` and `doctor --json` create the parent directory, write-ownership namespace and a five-prompt seed library, while reporting `libraryExists: false`. A healthy existing library remains exact. A malformed JSON file also remains exact and its error already includes the effective path. [Discovery](../evaluations/cli-doctor-discovery-v1/)

Use the existing observational file snapshot for storage diagnosis. Preserve the seed preview counts and report the absence consistently with the filesystem after the command completes. Keep healthy and malformed-file behavior compatible. This helps people checking which local library the CLI will use before initializing or importing data. Frequency remains unknown.

## Challenge

The normal first-use path can still seed a library when an actual operation needs it. The prior import preview established the distinction between planned seed counts and persisted data. Keep the text and JSON count contract usable while making the missing path status accurate. Clipboard availability prediction is a separate observation and remains outside this experiment. [Import preview experiment](047-read-only-import-preview.md)

## Criteria to freeze before implementation

1. Actual text and JSON diagnosis of absent explicit and configured destinations reports missing state and the effective path without creating files, directories or ownership artifacts. Keep planned seed counts and the machine-readable shape, and verify repeated diagnosis remains observational.
2. A healthy existing library with authored history and settings retains exact bytes, counts, schema and path. An existing malformed library keeps its exact bytes, nonzero status and actionable path error. A deliberate first-use command still creates the same intended seeded library when appropriate.
3. Run fixed and independent exact builds plus focused file-storage and packaging checks. Use disposable paths and a controlled child environment that leaves the OS clipboard and desktop input alone. No feature, migration or change to clipboard behavior is involved.
