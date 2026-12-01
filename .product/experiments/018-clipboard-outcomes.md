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
