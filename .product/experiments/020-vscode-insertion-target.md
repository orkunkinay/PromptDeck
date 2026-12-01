# 020. Keep VS Code insertion attached to its intended editor

## Preregistered hypothesis

An insertion command has an editor target before it opens prompt and variable pickers. If that target is captured and rechecked before writing, a change of active document during placeholder entry can stop with actionable feedback instead of inserting into another document. A command begun without an editor can retain its established clipboard fallback.

## Baseline and challenge

At `df671fd`, both tracked VS Code insertion branches read `activeTextEditor` after awaiting placeholder input. Source inspection also shows both branches recording usage after awaiting `editor.edit` without checking the returned boolean. These are separate mechanisms.

An isolated VS Code 1.147 host reproduced the target drift. Insert Prompt began in document A. While its placeholder input was pending, the probe displayed document B with the input still open. Accepting the placeholder inserted the prompt into B, left A unchanged and incremented usage. The native clipboard boundary in the generated temporary bundle was replaced with a recorder to prevent system clipboard changes. The repository source was unchanged.

Prioritise target drift because the actual host reproduces a write into the wrong document. The edit-result hypothesis remains open. An exploratory content-provider document kept its text unchanged while the edit API resolved true, so that probe does not establish a false-return failure.

## Acceptance criteria for the next experiment

- Insert Prompt begun in an editor stops before writing when a different document is active after placeholder entry. Both original and new documents stay unchanged, usage stays unchanged and no clipboard fallback occurs.
- Search Prompt followed by Insert applies the same target check.
- If the original editor disappears while input is pending, stop with feedback and no clipboard write or usage increment.
- Explain how to retry from the intended editor in visible feedback when a target changes. Cancellation continues to leave documents and usage unchanged.
- In the original editor, insertion at the cursor, replacement of selected text and multiple cursors still produce exact expected content and one usage record.
- A command begun with no editor keeps the existing clipboard fallback and its message. The probe captures that fallback through a temporary generated-bundle clipboard recorder.
- Use the fixed actual-host scenarios against separate builds. Typecheck, VS Code build and relevant existing tests must pass, then an independent reviewer challenges the native command paths.

## Smallest proposed experiment

Capture the target editor when the insertion action begins, before its prompt picker and placeholder input. Pass that target through the existing Insert Prompt and Search Insert paths. Before editing, require the intended editor to remain available and active. Keep the captured-absence path explicit so genuine no-editor use remains supported. On a stale target, report a clear retry message and return before an edit, copy or usage record. Keep edit-result handling as a separate follow-up unless a new native failure supports expanding this experiment.

No library migration, dependency or permission change is proposed. Revert the implementation independently if the fixed normal insertion controls fail.
