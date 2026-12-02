# Independent held non-GUI CLI editor checks

Four distinct cases are frozen before baseline or candidate inspection. Every editor process is an explicitly assigned Node script with ignored stdin and an owned TMPDIR. It opens the real packaged CLI document, writes one exact serialized draft and exits once. No window, graphical editor, clipboard, browser, keyboard or focus action is used.

- A second actual CLI removes the edited record. The stale command must preserve the remaining full file bytes, reject without a saved mutation and retain its exact local draft.
- A controlled raw fixture replaces the same command with a different persisted ID, current version and history. The stale edit must preserve that whole saved file. A later explicit fresh edit must start from the replacement, retain its identity and older histories, save the new informed body, clean its own temporary draft and leave the first retained draft exact.
- The complete synthetic library file is unlinked after the editor opens. The stale completion must preserve absence and must not initialize a new seed library. Its local draft remains recoverable.
- A controlled fixture changes only persisted usage counters and recency. The ordinary edited Save succeeds once, preserves those fields, settings and minor-version/history behavior, and cleans its temporary draft.

Every conflicting outcome requires a nonzero receipt with an explanation, zero successful native file replacements and exactly one advertised existing exact draft. The observer searches only its owned scenario tree, including its TMPDIR. The retained file must be private through owner-only file or immediate-parent permissions. It records both modes. Draft content must stay out of CLI stdout/stderr. The full synthetic draft is retained in the private test evidence to establish exact fidelity, then the observer removes its own files after measurements.

The preloader observes native rename attempts and successful commits for the library's canonical parent path. It does not alter a rename or force a conflict. The external editor is held outside the write transaction. Direct replacement, removal of the entire file and usage-only fixture assignment are labeled separately from actual CLI acknowledgements. No automatic retry is allowed. The replacement recovery starts a second explicitly authorized fresh editor after a known failure.

```sh
node .product/evaluations/stale-cli-editor-save-v1/independent/run.mjs SOURCE FULL_REVISION /tmp/independent-cli-editor.json
```

All four cases and constituent checks must pass. Normal first-use, cancellation, unchanged input, new prompts and versioned saves remain in the separate fixed suite. The receipt and saved bytes establish outcomes under deterministic overlap. They do not establish user frequency, editor integration beyond the assigned non-GUI child, latency or cross-platform behavior.
