# 049. Keep a changed CLI Add draft when creation fails

Discovery is complete. The fixed comparison and product trial are unstarted.

## Evidence and hypothesis

The actual packaged CLI rejected a changed external-editor Add when its command already existed. An independently completed Add while the editor was open produced the same rejection. Both cases preserved the saved owner but removed the private temporary document. A successful ordinary Add saved the same exact Unicode and CRLF body as v1 and cleaned up the draft. [Discovery](../evaluations/cli-add-editor-recovery-discovery-v1/)

Keep the changed private document through the creation attempt. If the Add fails, report the original recoverable document path and preserve the saved library. On success, cancellation or unchanged input, keep the existing cleanup. This helps people authoring a prompt in an external editor who encounter a collision after writing. Frequency is unknown.

## Challenge

CLI edit already owns the temporary document until it knows the write outcome. Reuse that recovery path for Add. Avoid a second write solely to rescue an existing document and keep its text out of diagnostic output. Preserve explicit commands, existing collision handling and ordinary Add from flags, files and stdin. [CLI editor experiment](046-stale-cli-editor-save.md)

## Criteria to freeze before implementation

1. Actual packaged CLI Add with a private non-graphical editor rejects existing-command and concurrent-command collisions. A single actionable private path retains the complete changed document and normal status remains nonzero. The existing library, versions, aliases and settings stay exact. No duplicate acknowledgement, automatic retry or draft text in feedback.
2. Independently check a separate failure cause, such as competing alias ownership or invalid authored frontmatter, and verify one deliberate recovery action. A successful Add and first-use Add save exactly one intended v1 and clean up. Cancellation and unchanged text retain their existing outputs and bytes.
3. Run fixed and independent exact-build tests, existing editor and file ownership regressions, types and package checks. Use disposable libraries and a controlled non-graphical editor process. No native host, global input, focus, clipboard, new dependency or storage format is involved.
