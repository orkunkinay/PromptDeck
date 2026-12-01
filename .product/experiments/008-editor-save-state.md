# 008. Show unsaved variant and placeholder edits

## Preregistered hypothesis

If the editor's save state compares the authored variant and placeholder fields with the current saved prompt, users can recognise that metadata edits still need saving. A recent successful-save message should yield to new unsaved edits. Pending operations and errors must remain visible.

## Baseline and challenge

The actual Chromium probe at `1095ab5` starts each observation with a freshly loaded seed prompt. Changing the title changes Saved to Unsaved changes. Renaming a variant, adding a variant, changing a placeholder default and changing its input kind each leave Saved visible. The current dirty comparison covers basic text fields and content, while variants and variables are omitted. [Baseline](../evaluations/editor-save-state-v1/baseline.json)

Comparing complete prompt objects would include usage counters and generated timestamps. Variant rename and restore updates timestamps even when the authored fields return to their saved values. Compare the relevant authored variant fields and placeholder metadata instead. Keep derived dirty state in render, using the existing draft and prompt state.

## Acceptance criteria

- The unchanged five baseline scenarios show Unsaved changes after each edit. A clean editor still shows Saved.
- Variant name, suffix and body edits, adding/removing a variant, and placeholder default/input-kind edits are recognised before Save.
- Restoring an edited field to its saved value clears the unsaved indicator. Adding and then removing a new variant clears it. Generated timestamps alone do not mark content dirty.
- A successful save followed by reload persists the edit and shows a clean state. A new edit during the recent Saved locally notification immediately shows Unsaved changes.
- Saving... and save-error feedback remain visible while the draft is dirty. Existing title, command, alias, tag, description and body dirty behavior retains its normal semantics.
- Same-ID passive usage/settings refresh preserves the draft and its dirty state. Genuine selection and saved authoring refresh retain the existing editor reset behavior.
- Typecheck, focused manager regressions, production build and browser smoke tests pass. An independent reviewer must verify the displayed state and persisted content through the actual extension before acceptance.

## Smallest experiment and rollback

Extend the existing editor dirty predicate to the missing authored fields and adjust SaveState's precedence for a stale successful-save notification. Keep the change within PromptEditor, SaveState and focused regression coverage. Use a separate isolated baseline and candidate extension build with synthetic libraries. Reverse the implementation commit if state feedback or persistence regressions appear.

The version rail edits parent prompt objects directly and has a separate draft ownership boundary. This experiment concerns fields edited inside PromptEditor. It does not establish conflict handling for concurrent substantive saves or edit-during-save completion.
