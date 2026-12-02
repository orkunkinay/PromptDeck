# 049. Keep a changed CLI Add draft when creation fails

Accepted. The tested change is integrated in `883616c783f598002c6c5a56e97c074710a6f166`.

## Evidence and hypothesis

The actual packaged CLI rejected a changed external-editor Add when its command already existed. An independently completed Add while the editor was open produced the same rejection. Both cases preserved the saved owner but removed the private temporary document. A successful ordinary Add saved the same exact Unicode and CRLF body as v1 and cleaned up the draft. [Discovery](../evaluations/cli-add-editor-recovery-discovery-v1/)

Keep the changed private document through the creation attempt. If the Add fails, report the original recoverable document path and preserve the saved library. On success, cancellation or unchanged input, keep the existing cleanup. This helps people authoring a prompt in an external editor who encounter a collision after writing. Frequency is unknown.

## Challenge

CLI edit already owns the temporary document until it knows the write outcome. Reuse that recovery path for Add. Avoid a second write solely to rescue an existing document and keep its text out of diagnostic output. Preserve explicit commands, existing collision handling and ordinary Add from flags, files and stdin. [CLI editor experiment](046-stale-cli-editor-save.md)

## Criteria to freeze before implementation

1. Actual packaged CLI Add with a private non-graphical editor rejects existing-command and concurrent-command collisions. A single actionable private path retains the complete changed document and normal status remains nonzero. The existing library, versions, aliases and settings stay exact. No duplicate acknowledgement, automatic retry or draft text in feedback.
2. Independently check a separate failure cause, such as competing alias ownership or invalid authored frontmatter, and verify one deliberate recovery action. A successful Add and first-use Add save exactly one intended v1 and clean up. Cancellation and unchanged text retain their existing outputs and bytes.
3. Run fixed and independent exact-build tests, existing editor and file ownership regressions, types and package checks. Use disposable libraries and a controlled non-graphical editor process. No native host, global input, focus, clipboard, new dependency or storage format is involved.

## Decision and learning

The fixed suite improved from **4/6 to 6/6**, and **52/60 to 60/60** checks. The independent suite improved from **1/3 to 3/3**, and **13/18 to 18/18** checks. Existing and competing owners stay exact across a rejected Add. The changed document remains at the reported private path after collision or parse failure. A deliberate fresh Add recovered the exact content and created the intended v1 while retaining the existing alias owner. [Fixed evaluation](../evaluations/cli-add-editor-recovery-v1/candidate-first.json) [Independent review](../evaluations/cli-add-editor-recovery-v1/independent/review.md)

Committed Adds release the draft before sending the normal success acknowledgement, outside the mutation error handler. A separate controlled cleanup-failure probe verified **6/6** checks on both revisions, including a successful saved row and a warning. Cancellation and unchanged input retain their cleanup behavior. **252** unit tests, **12** headless Chromium smoke tests and **13/13** external-editor regressions passed. Eight optional IndexedDB tests were skipped. The integrated CLI matched the evaluated build byte for byte. The established body-memory search miss remains. [Integrated verification](../evaluations/cli-add-editor-recovery-v1/integrated-verification.json)
