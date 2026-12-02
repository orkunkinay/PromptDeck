# Delayed New operation discovery

Actual isolated Chromium at accepted product source `d6c976b4cb420ae41f56f3d30063369d859315f7` reproduces loss of later UI work while New waits for a saved-library read. This is controlled synthetic evidence at 1280×900. It provides no frequency, adoption or human-time estimate. [Raw record](discovery.json) includes exact before/after records, five editor fields, active element/value/selection, observed messages, source/bundle hashes and preflight receipts.

| Journey | Actual observation |
| --- | --- |
| Ordinary keyboard New | After Search→Tab→Enter and settled creation, BODY had focus. Typing `First` left title `New Prompt`. Saved records stayed identical and no writes occurred. |
| Hold New read, type in Search | The read was held before native dispatch. Search contained `Later search` with caret12 before release. Completion retained Search focus but cleared its value and moved caret to0. Next typing produced Search value `First`. |
| Hold New read, edit existing prompt | Actual title/body/aliases/Changelog edits were captured while the read was held. Release opened a blank stage and replaced every edited field. The active Changelog input remained focused, changed to `Saved edit`, and the next typing produced `Saved editFirst` in the new stage. Explicitly returning to the original prompt showed original saved fields with no retained edited draft. |
| Cancel New from edited stage | Native confirmation cancellation retained exact title/body/other fields. No matching held read was dispatched and no writes occurred. |

The wrapper arms only for one `PROMPTS_LIST` and releases it to the original native runtime. Preflight separately calls callback and Promise forms, verifies each is held, forwards once and receives a real successful saved-list reply. Actual manager cases used callback delivery, each exactly once. Fixture replacement and saved-state observation use the captured native API directly and are outside product request/write counts. Saved-record deep equality includes the complete library object. Settings and recovery-copy bytes were not measured because this discovery concerns a read-only stage transition.

The old-editor example shows that focus element identity alone cannot establish editing continuity. React can reuse the same focused Changelog element for a different draft and replace its value. Capture draft identity, exact fields and the next keystroke destination.

```sh
node .product/evaluations/delayed-new-discovery-v1/run.mjs DIST FULL_REVISION OUTPUT_JSON
```

This first run completed without observer repair. The disposable profile closed and was removed in `finally`. No user browser, clipboard, product source, saved user library, ledger or external write was involved.

## Root-cause options to challenge

The current New handler calls `leaveDraft` before awaiting a fresh list, derives a suggested command from that list, then selects the staged prompt and clears Search unconditionally. The read makes command suggestions fresher but does not reserve them. Another tab can claim the same command immediately afterward.

The accepted 033 contract explicitly allows two tab-local drafts to choose the same suggested command or identity. Its first Save transaction checks absent identity and command/alias ownership atomically. Therefore a candidate could create the local stage synchronously from the already displayed authoritative list, retain the same generated independent ID and leave collision handling to first Save. This removes the await boundary causing the observed losses. The 033 preregistration does not require a fresh read on New. The actual 033 source retained it when replacing the former eager saved-record creation, and the experiment record does not provide a separate measured reason for requiring that read.

This simpler alternative needs startup-before-first-load coverage. `persistedPrompts` starts empty, so the first suggestion may already be owned by seeded or concurrent saved data. First Save must still reject exact/case/alias collisions and preserve the draft. A late initial load must retain the stage and must not retarget keyboard focus. Test one real startup creation and one collision/retry before accepting. Using the cache is a proposed experiment, not an accepted behavior.

If live suggestions prove essential, keep the read and bind its completion to the activating editor/query and later interaction. A title-focus guard alone leaves the observed Search reset and old-draft loss intact. Either alternative needs a one-time New title handoff, cancellation/dirty controls, and the existing 033/037 fixed regressions.
