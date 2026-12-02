# Independent direct CLI no-change editing

Five groups are frozen before candidate inspection. They run actual built CLI processes with closed stdin against owned local files. Every command omits `--edit`; EDITOR and VISUAL point at false as a fail-closed safeguard. No editor, desktop, global input or clipboard is used.

The exact lookup group covers a saved alias, a case-insensitive ID with `--minor`, and canonical command with `--new-version`. Each must return successful no-change guidance, name an actual edit option and preserve complete bytes/history/settings and the filesystem tree. Tree observations include file content hashes, mode, inode and mtime, excluding atime caused by reading.

A fuzzy-only command prefix stays an exact not-found operation with status2. Separate absent-library fixtures test a planned known seed and an unknown exact target. The known seed gets no-change guidance, while the missing target keeps status2. Neither may initialize a file or directory. Complete before/after tree and bytes are retained.

The explicit-input group clears description with `--desc=` and clears body with `--content= --minor`. Both are real authored writes, acknowledge Updated, retain identity/settings and preserve the current minor-version behavior. A malformed existing JSON file keeps its original read-error status and exact bytes. Its tree is recorded separately; the legacy writer may create an empty ownership namespace even when parsing fails, and that incidental baseline effect is not mislabeled as content corruption.

```sh
node .product/evaluations/cli-edit-without-changes-v1/independent/run.mjs SOURCE FULL_REVISION /tmp/independent-empty-edit.json
```

All five groups and constituent predicates must pass. Fixed cases separately cover ordinary initialization, pipe/file sources, version creation and non-GUI external-editor flow. Only disposable synthetic state is used and removed. No timing, user-comprehension, import effect or frequency claim follows from these checks.
