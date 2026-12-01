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

## Results and decision

**Accepted** at `0385148`. Insert Prompt and Search → Insert capture the editor before opening their pickers. An editor that remains the active target accepts the prompt through the shared write path. If the original view closed or a different view is active, the command leaves the documents alone and offers a retry from the intended editor. A command explicitly started without an editor retains its capture-time clipboard route.

The fixed native VS Code 1.147 suite improved from **6/9 to 9/9**. Both target drift cases and the closed-target case preserved content, usage and the controlled clipboard state and showed the warning. All cursor, selection, multi-cursor, search, cancellation and no-editor controls passed. The separate native evaluation passed **4/4** for returning to the original pane, declining to write into a different pane showing the same document, and keeping the captured no-editor outcome after another editor appears. [Native measurements](../evaluations/vscode-insertion-target-v1/)

The combined source passed 208 unit tests, 12 Chromium smoke tests, root and VS Code typechecks, browser and VS Code builds, package policy and unchanged frozen v1 scores of search 9/10, CLI 4/4 and browser 6/6. Four optional IndexedDB tests were skipped. The temporary native evaluation records clipboard calls and invokes real picker, editing and notification APIs. The separate false edit-result hypothesis remains open.

## Learning and boundary

VS Code can recreate an editor view while two documents visit the same pane, even if the same document later becomes visible again. The guard compares the actual editor view, which conservatively aborts if that original view was replaced. Returning to an original pane that kept its editor view works. Assert the actual selected view, document and pane along with the final text. The first holdout incorrectly inferred those transitions from API calls and is retained in the evidence.
