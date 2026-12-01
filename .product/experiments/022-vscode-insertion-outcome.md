# 022. Record native prompt use only after a reflected insertion

## Preregistered hypothesis

If VS Code insertion checks whether its intended edit is reflected in the target document before recording usage, read-only targets can report an actionable failure without a false usage count or clipboard side effect. Preserve successful insertion and intentional exact-text replacement even when that replacement makes no visible text change.

## Baseline and challenge

The accepted target guard keeps insertion attached to the original editor. It does not verify the edit outcome. In the actual VS Code 1.147 host, a read-only content provider and a read-only filesystem provider both accepted the native edit request with a boolean true, while the document text and version stayed unchanged at the promise resolution and after 500 ms. Insert Prompt and Search Insert each incremented persisted usage and gave no failure feedback. Writable untitled and filesystem controls changed the document and recorded one use.

The probe recorded the real builder insertion operation and native return value in a temporary generated-bundle wrapper. It forwarded the edit unchanged. Unique document URIs removed a repeated-document harness ambiguity. Native clipboard calls were replaced with a file recorder and notifications were recorded and forwarded. The repository source was unchanged.

The documented native edit API returns a boolean indicating whether edits could be applied. A direct concurrent API control returned true and false for two competing edits. That control is outside PromptDeck command acceptance cases. A boolean-only fix would still miss the reproduced read-only no-effect result. [VS Code TextEditor API](https://code.visualstudio.com/api/references/vscode-api#TextEditor) · [Readonly document providers](https://code.visualstudio.com/api/references/vscode-api#TextDocumentContentProvider)

## Acceptance criteria

- In both Insert Prompt and Search Insert, a read-only content-provider or filesystem-provider target remains unchanged, records zero uses, performs no clipboard write, and displays a clear failure with an editable-document or explicit-copy recovery action.
- The decision uses the native edit outcome and observable document state. It must account for the actual reflected result at promise resolution rather than assuming true establishes a mutation.
- Ordinary untitled and writable filesystem insertion still produce exact content with one usage record.
- Replacing a selection with identical text is a successful intended no-op and keeps its previous usage behavior. It must not produce a false failure solely because the text or version does not change.
- Multiple cursors receive the prompt at each selection with one usage increment. A multiline LF prompt inserts through a CRLF document with the native line-ending normalization.
- Cancellation leaves document, clipboard and usage unchanged.
- Preserve the prior target-drift and initially absent-editor behavior through the fixed 020 suite.
- Run the same frozen actual-host cases against baseline and candidate, then VS Code typecheck/build and relevant existing tests. An independent evaluator must challenge no-op, line-ending, selected-range or multiple-selection boundaries before acceptance.

## Smallest proposed experiment and rollback

Keep the change within the existing shared native insertion helper. Capture the document version and whether any selection's replacement should change content. Normalize prompt line endings to the document's EOL for that comparison. Compare selection offset length first and read selected text only when its length equals the normalized prompt, bounding that read to the prompt length. A false native response or an unchanged document version when a change was expected identifies a failed insertion. True intended no-ops keep their prior successful behavior.

On failed insertion, give an editable-document or explicit Copy Prompt message and return without forcing a clipboard fallback. Revert the implementation if this outcome check rejects supported normal insertion behavior. The measured native controls reflect successful edits at promise resolution, so the candidate can evaluate that state without introducing a timing delay.

The outcome benchmark preserves native return values, document version and text at promise resolution, settled text, library usage, copies and feedback. It does not infer how common this failure is among PromptDeck users. No migration or dependency is proposed.
