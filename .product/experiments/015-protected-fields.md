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

## Results and decision

**Accepted** at `8b4b574` and `d9a1650`. The controller excludes observable credential fields before command detection and key ownership. In the original six-field trace, all four observable credential fixtures stopped opening the palette. Ordinary and unmarked closed-shadow inputs retained their corresponding baseline behavior. [Fixed candidate](../evaluations/protected-fields-v1/candidate.json)

Independent Chromium results improved from **4/12 to 12/12**. Observable fixtures recorded unchanged trigger text, zero extension value reads, additional library loads, usage records, clipboard calls and options opens. The host received Enter, Escape and Ctrl+K with default behavior available. An additional same-shadow focus transition exposed a stale palette in the first implementation. The revision passed the expanded **13/13** and a separate **2/2** verification using ordinary and host-keyboard focus moves. [Independent comparison](../evaluations/protected-fields-v1/) · [Same-shadow verification](../evaluations/protected-fields-v1/independent-shadow.json)

The isolated integrated archive passed typecheck, 190 unit tests, 12 Chromium smoke tests, packaging and the unchanged frozen benchmarks. Four optional IndexedDB cases were skipped. No real credentials, library or clipboard were used.

## Learning and boundary

Composed events can expose an open-root field but omit a transition when the old and new targets share a retargeted host. Check focus separately from input and key routing. An unmarked closed-root password remained observable only as an opaque host. The synthetic fallback still opened and recorded usage for an accepted match there, as it did for the opaque text control. The accepted protection covers fields whose type or credential autocomplete is visible to the content script.
