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
