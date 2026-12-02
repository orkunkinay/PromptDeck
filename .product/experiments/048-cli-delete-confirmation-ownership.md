# 048. Bind CLI deletion to the prompt the user confirmed

Accepted. The tested change is integrated in `cc633759c67d0a14fc393e6f6009c4146066514f`.

## Evidence and hypothesis

The packaged CLI displayed a deletion confirmation in an isolated pseudoterminal. A second packaged CLI then completed a versioned edit, or removed and recreated the same command. When the first command received an affirmative answer, it deleted the newer prompt and reported success. The recreated record reused the same command-derived ID. Ordinary confirmation and cancellation controls passed. [Discovery](../evaluations/cli-remove-confirmation-discovery-v1/)

Carry the saved prompt behind a terminal confirmation into the file write transaction. Apply the removal only while the current identity and authored state still match. If either changed, preserve the complete current library and report how to review and confirm again. This matters when multiple processes or integrated tools share one file library. Frequency remains unknown.

## Challenge

Comparing the prompt ID alone misses an ordinary remove-and-recreate operation. Comparing before the write transaction leaves a race. Reuse the authored-state check established for stale CLI Save, and exercise usage-only and unrelated changes to avoid needless rejection. Keep direct noninteractive removal and explicit `--yes` under their existing semantics. Delay no write lock while waiting for terminal input. [CLI editor experiment](046-stale-cli-editor-save.md)

## Criteria to freeze before implementation

1. Hold the actual packaged CLI at the emitted confirmation in an owned private pseudoterminal. Finish a second actual CLI edit or remove/recreate before sending a single affirmative response. The stale confirmation returns a nonzero result with actionable feedback, makes no write or repeated confirmation, and preserves current file bytes, prompt, versions, unrelated prompts and settings.
2. Independently cover alias ownership after a waiting confirmation and deletion or loss of the original library where practical. A stale confirmation cannot remove a different prompt or initialize a replacement file. An explicit fresh confirmation against an intentionally selected current prompt can still succeed.
3. Ordinary affirmative, cancellation, `--yes`, noninteractive invocation and removal with only usage or unrelated changes preserve their existing behavior. Record exact output and complete libraries. Use independent and fixed exact-source CLI evidence, file-ownership, package, type and focused headless checks. No graphical terminal, global input, user focus, system clipboard or real library is involved.

## Decision and learning

The unchanged fixed suite improved from **5/7 to 7/7**, and **59/70 to 70/70** checks. The unchanged independent suite improved from **1/4 to 4/4**, and **20/31 to 31/31** checks. An old confirmation cannot delete a newer edit, an equal-ID replacement or the next owner of a reassigned alias. The missing file stays absent. A new confirmation names and can remove the current owner after explicit review. Ordinary confirmation, cancellation, bypass, unrelated change and usage-only controls pass. [Fixed evaluation](../evaluations/cli-delete-confirmation-v1/candidate-provenance.json) [Independent review](../evaluations/cli-delete-confirmation-ownership-v1/independent/independent-review.md)

The CLI passes the earlier prompt only after an affirmative terminal confirmation. The existing transaction checks the exact token resolution and authored state before removal. The same comparison continues to protect external-editor Save. No ownership claim is held during confirmation. The integrated build matched the evaluated CLI byte for byte. **251** unit tests, **12** headless Chromium smoke tests, **17/17** write ownership, **7/7** import preview and **13/13** external-editor cases passed. Eight optional IndexedDB tests were skipped. The established body-memory search miss remains. [Integrated verification](../evaluations/cli-delete-confirmation-v1/integrated-verification.json)
