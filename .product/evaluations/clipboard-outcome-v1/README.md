# Clipboard outcome

Run `node .product/evaluations/clipboard-outcome-v1/run.mjs <extension-dist> <source-revision>`
with a production extension build and Playwright Chromium. A disposable
profile exercises explicit copy and fallback after a host veto. Each action
is tested against unavailable, denied and successful clipboard writes. The
mock targets only the extension's isolated execution context. No system
clipboard operation is performed.

The baseline passed both allowed controls. Four failure cases either claimed
success without a write or surfaced an unhandled rejection. The probe keeps the
same draft and retries after synthetic permission recovery. [Baseline](baseline.json)

The current baseline repeated the original result of 2/6. The first candidate
passed 4/6 because releasing Control overwrote failed-copy feedback. The final
candidate passes the unchanged 6/6, including all four permission-recovery
retries. Keep these artifacts separate from the native fallback smoke result,
which exposed an intermediate controller notification issue.

Independent API cases cover false or throwing legacy commands, denied modern
methods, structured MIME success and ordered fallback, copy-event data errors,
and deferred copy after a focus or text change. The final API probe passes
11/11. Six independent palette cases and three host-restoration cases pass.
The existing rich-veto regression passes 8/8. Native smoke testing uses the
repository's existing Chromium fixture and permissions.

A successful API resolution or native legacy copy-action result indicates
success. The existing legacy path now checks that result, handles preparation
errors and restores focus through cleanup. The W3C editing draft describes
using the copy action's return value for the command. These mocks verify method
outcomes without claiming paste behavior in another application.
[W3C editing draft](https://w3c.github.io/editing/docs/execCommand/#the-copy-command)

Copy completion can be stale if its action, command, chosen prompt, target text
or deep focus changed. A stale completion leaves current UI and text alone.
An OS clipboard operation already in progress cannot be canceled by this
guard. Source/probe hashes are in provenance.json. Combined gate outcomes are
in verification.json.
