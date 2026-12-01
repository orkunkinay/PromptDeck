# 009. Keep keyboard focus inside the backup preview

## Preregistered hypothesis

A named native modal dialog can keep the backup review in the foreground, move focus to its introduction on entry, support Escape cancellation and restore focus to Import backup after close. Native modal behavior can provide background inertness and keyboard containment without a custom focus trap.

## Baseline and context

The actual Chromium probe at `31e039393f6adb4c85ff93a61cad7adc25eeba17` found zero dialog roles. Opening a valid backup left focus on the background Import backup button, and Tab reached Export selected Markdown behind the preview. Escape did not close it. Cancel closed the preview and left focus without an actionable target. This prevents a keyboard user from entering and leaving the backup review predictably. [Fixed baseline](../evaluations/import-dialog-v1/baseline.json)

W3C's dialog pattern describes background content as inert while a modal is open, focus moving inside on entry, a contained Tab sequence, Escape closure and focus returning to the invoker. The preview contains structured information and can be tall, so its title is a suitable initial focus target. [W3C modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)

## Smallest implementation plan

Use a native `dialog` opened through `showModal()` when the preview mounts. Connect its accessible name to the visible heading. Focus that heading with `tabIndex=-1` after opening so the top of the review stays in view. Use the native backdrop for the existing visual overlay, keep the scrollable panel and breakpoint layout, and retain all strategy, confirmation, notice and Apply controls.

Handle the native cancel event through the same cancellation callback as Cancel. Respect the import-in-progress guard introduced by the stale-preview experiment. Close the native dialog when the preview unmounts and verify focus restoration to the original Import backup button. Add explicit restoration only if actual browser evidence shows native restoration is insufficient. Keep dialog lifecycle independent of mode, confirmation and refreshed plan updates so these edits do not reset focus or reopen it.

Implementation must start after cycle 007 releases ownership of the manager and preview source. Re-read that final behavior before changing it. This preregistration authorizes no source change until the next session's implementation instruction.

## Acceptance criteria

- The fixed dialog baseline probe on the candidate reports one named dialog and focus inside on entry.
- Initial focus is on the preview introduction, with the heading visible at desktop and narrow widths.
- Repeated forward and reverse Tab traversal stays within the foreground preview. Background export, prompt selection and destructive controls cannot receive keyboard or pointer activation while it is open.
- Escape and either Cancel control close an idle preview, preserve library contents and return focus to the invoking Import backup button. Reopening the same file still works.
- The existing busy guard prevents cancellation during an active import. Stale-plan notices, refreshed confirmation, and duplicate-Apply protection retain their measured behavior.
- Selecting Replace still requires the existing confirmation. A safe merge still applies once, closes the preview and presents the result. Errors and stale-plan feedback remain visible and operable.
- At 1,280, 900, 640 and 375 pixels wide, the dialog can scroll to all controls without horizontal page overflow. Open/close returns users to a usable manager state.
- Typecheck, relevant manager and stale-import regressions, the fixed backup/dialog journeys and browser smoke tests pass. An independent actual-browser review must challenge focus, cancellation and apply boundaries before acceptance.

## Validation and rollback

Build baseline and candidate into distinct unpacked extension directories and use temporary Chromium profiles with synthetic backups. Run the unchanged dialog baseline, then a separate fixed holdout covering Tab wrapping, Shift+Tab, Escape, Cancel, both Apply outcomes and the import-in-progress boundary. Record native focus targets, accessible names, library effects and viewport measurements. Screen-reader announcements require a separate assistive-technology evaluation.

Revert the dialog source commit independently if containment, restoration, import guards or responsive access fail. The experiment needs no dependency, permission or data migration.

## Post-challenge preregistration

The first native-dialog candidate correctly announced its name, initially focused the heading, blocked the background, restored Import backup after Escape/Cancel and passed all six existing stale-import UI cases. Repeated keyboard traversal still reached Chromium's browser-chrome focus boundary, where `document.activeElement` became the page body. That failed the registered strict focus-containment criterion at all four widths. The native modal kept background controls inert, so the failure is distinct from the original background-button traversal.

Revise the candidate with a small dialog-local Tab endpoint handler. Resolve the current enabled tabbable controls at key time, wrap forward Tab from the last control to the first and reverse Tab from the first control or introductory heading to the last. When Apply disables all interactive controls, Tab should keep the introductory heading focused. Keep native modality for pointer inertness and Escape handling. Repeat the unchanged traversal probes and independent checks, preserving the first candidate's result.

## Results and decision

**Accepted after revision.** Source e3d473e opens a named native modal, focuses its introductory heading, restores the captured invoker when React removes it, and wraps only Tab endpoints among current enabled controls. When Apply disables the controls, a layout effect moves focus to the introduction before another keyboard event can reach the document.

The fixed v1 probe now reports one dialog, heading focus on entry, Cancel after Tab, Escape closure and Import backup focus after close. The final own browser workflow passed five groups across four widths and a held replacement request. The independent final review passed 35 checks for dialog semantics, repeated Tab movement, pointer inertness, scrolling, Escape/Cancel restoration, disabled confirmation, and the pending-import boundary. The existing six-case stale-import UI journey passed. [Raw observations and probes](../evaluations/import-dialog-v2/)

The native first candidate left the page focused on browser chrome at Tab boundaries. W3C H102 explicitly permits browser chrome as part of native dialog traversal, so this was a mismatch with the experiment's stronger contained-sequence criterion. The revision keeps native inertness and adds local endpoint wrapping. The next independent pass caught that disabling a focused Apply control could move focus to the body before the first Tab reached the dialog handler. Focusing the introduction synchronously on the busy transition resolves that boundary. Both earlier observations are retained. [W3C H102](https://www.w3.org/WAI/WCAG22/Techniques/html/H102)

Production build, typecheck, the focused manager tests, package policy and all 12 Chromium smoke tests passed. The own actual-browser probe also verified Shift+Tab from the introductory heading and wrapping with Apply disabled. No permission, dependency or migration was added.

## Learning and remaining limits

Measure the first key after a control becomes disabled. A test that presses Escape before inspecting busy-state focus can mask that transition. Keep a normal success path and stale-preview path alongside the focus experiment so accessibility work also verifies data outcomes.

The modal's structured review content is named through its heading. Screen-reader announcements need assistive-technology testing. The page cannot be operated through the background while the preview is open. Browser keyboard shortcuts and explicit cancellation remain available. Busy imports retain cycle 007's protection against cancellation and uncertain-outcome replay.
