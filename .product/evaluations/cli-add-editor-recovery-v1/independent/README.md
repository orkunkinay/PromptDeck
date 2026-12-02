# Independent Add recovery holdouts

Frozen before inspecting or running a product candidate for [049](../../../experiments/049-rejected-cli-add-draft-recovery.md). Three separate causes/outcomes complement the fixed command-collision suite. This runner uses distinct commands, an existing alias owner and a literal CRLF/Unicode local draft.

```sh
python3 .product/evaluations/cli-add-editor-recovery-v1/independent/run.py SOURCE REVISION NODE_EXECUTABLE OUTPUT_JSON
```

The alias scenario uses an actual pre-existing prompt owning `/independent-held-alias`, then writes a changed Add document for a distinct command with that alias. Rejection must leave the library bytes exact, exit nonzero and advertise one usable exact local document in a private scratch directory. The malformed case writes a changed frontmatter document with no closing delimiter and requires the same byte preservation/recovery behavior. Each subprocess has one explicitly assigned non-graphical editor invocation, ignored stdin, an owned `TMPDIR`, and a separate saved-library path. Feedback must not print the local body sentinel.

The alias case then performs one deliberate recovery action. Only if an actual retained document exists does a new actual CLI Add run its controlled editor against that file. It changes the command and removes the competing alias while preserving the recovered CRLF/Unicode body exactly. Successful recovery requires one intended v1, the unchanged original alias owner, one explicit new editor invocation and feedback without the draft body. The runner does not reconstruct a missing recovery document from its diagnostic receipt to make the baseline pass.

A normal Add clear control saves the same body in one v1, cleans its original scratch file/directory and leaves no recovery document. Fixed evaluation separately covers command ownership, concurrent creation, cancellation and first use. The current independent checks do not claim that a malformed document can be automatically corrected. It is retained for deliberate user repair.

The raw output records complete before/after libraries, actual subprocess receipts, editor input/output, candidate recovery paths/modes and invocation counts. Original draft bodies appear only in synthetic evaluation evidence, not the CLI's user-facing feedback. Script/scenario/editor and packaged-bundle hashes establish the exact comparison. Every scenario passes only when all named checks pass. Any observer failure must be retained before a paired correction. All subprocesses return under a bounded timeout, and owned retained documents/library paths are removed by evaluator cleanup after their existence and bytes are verified. The product's retention behavior is observed before that cleanup.

No graphical editor, user shell configuration, window focus, global input, keyboard/mouse device or system clipboard is touched. This is independent synthetic process evidence, with actual human recovery effort and usage frequency unmeasured. Baseline awaits the explicitly approved exact comparator.
