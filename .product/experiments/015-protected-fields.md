# 015. Keep the palette out of observable credential fields

## Preregistered hypothesis

A local prompt helper has no editing task in a password or one-time code control. If it identifies the observable field before reading a value or updating its opaque-input tracker, typing a trigger in that control should behave like ordinary host typing. Adjacent text and supported opaque editors should keep their normal behavior.

## Baseline and challenge

In a disposable Chromium fixture, PromptDeck opened the palette after a synthetic trigger in a password field, a revealed text field marked current-password, a one-time code field and password fields in open and closed shadow roots. A regular text field also opened the palette as expected. An independent event probe found that open roots expose the input in the composed path. Closed roots exposed the host alone. [Fixed baseline](../evaluations/protected-fields-v1/)

Removing password from the text-input predicate alone is insufficient. The controller sends unrecognised input events into a separate opaque tracker. Gate the observable password and credential autocomplete fields before both paths. A custom opaque editor and an unmarked closed-root credential field can be indistinguishable to a content script. This bounded experiment covers observable fields and exposes the remaining limitation. Broadly removing opaque support requires separate evidence and a compatibility decision.

## Acceptance criteria

- The palette stays hidden in observable password, revealed password and one-time code fields, including password in an open shadow root. The trigger text remains untouched. No usage record or clipboard write occurs.
- Moving from an open ordinary palette into an observable credential control resets prior state. Enter, Escape and text editing follow the host's normal behavior there. When the user returns to an ordinary field, a fresh trigger works.
- The exclusion runs before direct snapshot and opaque input tracking, including a password nested in a contenteditable ancestor. Ordinary text and existing opaque-editor control tests pass.
- Record the unmarked closed-shadow result explicitly and keep the fixed baseline. Claim only the observed protected scope. Typecheck, focused tests, build, package policy and Chromium smoke pass, with independent review of actual event routing.
