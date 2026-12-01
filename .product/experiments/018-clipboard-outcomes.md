# 018. Preserve the command when copying fails

## Preregistered hypothesis

The palette can report a successful copy only after a clipboard method indicates success. If the structured, legacy and plain-write paths are unavailable or denied, the original command should remain, usage should stay unchanged, and the palette should show the failure in place so the user can try again.

## Baseline and challenge

In six fixed Chromium scenarios, both successful controls worked. When modern clipboard access was absent and the legacy command returned false, explicit copy removed the trigger and recorded usage despite zero writes. Direct fallback displayed Copied and also recorded usage. When the plain-write API rejected, explicit and fallback actions produced an unhandled rejection and left the prompt title as visible feedback. The mocks ran inside the isolated extension. [Fixed baseline](../evaluations/clipboard-outcome-v1/)

Check clipboard outcomes at the copy boundary, maintain its ordered format fallbacks, and render the guarded error through the palette's existing message state. Keep the original command selection and focus. A retry should use the same selected prompt after permissions recover. The experiment does not need clipboard permissions, a new copy mode, or a real OS write.

## Acceptance criteria

- All six fixed scenarios pass. A denied or unavailable clipboard keeps the trigger, surrounding text and editor focus, displays a visible copy failure, adds no usage and produces no unhandled rejection.
- A successful retry follows a single explicit user action with the same command still focused. It produces one controlled clipboard write and the correct usage count. The four failure scenarios all retry.
- Direct allowed insertion, successful explicit copy cleanup, successful direct fallback, multiline clipboard formats and host veto behavior retain their existing results.
- Independent browser review probes any false-return or exception branch and confirms a genuine positive control. Focused tests, build, package policy and existing Chromium smoke pass.

## First browser challenge

The first candidate passed four of the six fixed scenarios. It preserved commands and focus, avoided usage on failed copies, and produced no rejected-promise leak. Explicit Ctrl+Enter failures still lost their visible error when releasing Control triggered a caret refresh that reopened the same command state. The adapter result was correct and the feedback was overwritten.

Retain that candidate result. Modifier-only key releases should not rescan an unchanged caret or clear copy feedback. Add a focused regression for Control release after a failed copy, then repeat the unchanged six browser scenarios.

## Existing native fallback regression

The first committed source eb7979a passed all six clipboard outcome scenarios and the independent API branches, but the existing Chromium smoke suite passed 11/12. Its fallback fixture restores the command while handling the extension's synthetic input notification. The controller's document-capture input listener first saw the proposed inserted content and dismissed its own palette before the host target listener restored the command. The new command-identity guard then incorrectly marked the eventual clipboard result stale.

Preserve that failed gate and revise only notification ownership. Mark the exact input events created by the extension's insertion dispatcher in a module-local WeakSet. The controller should ignore those own notifications while hosts continue receiving them. Actual host and user input remain observable, and the explicit service result still controls success or failure. Keep the async ownership guard intact and rerun the unchanged native fallback test, all existing smoke cases and clipboard outcome scenarios.
