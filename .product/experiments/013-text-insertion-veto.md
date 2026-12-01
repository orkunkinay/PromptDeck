# 013. Respect a text field's beforeinput cancellation

## Preregistered hypothesis

A cancelable beforeinput event gives the host text field a way to take responsibility for or decline an edit. The plain input adapter should verify a host-applied edit before announcing success. When the host cancels without applying the edit, the adapter should leave the draft unchanged and follow the existing clipboard fallback if copy succeeds.

## Baseline and challenge

A localhost Chromium fixture reports the extension's proposed edit as canceled, yet the textarea value changes and the typed trigger disappears. The allowed and host-handled controls both produce the expected prompt. [Baseline and probe](../evaluations/insertion-veto-v1/)

The W3C Input Events Level 2 working draft describes a cancelable beforeinput event for ordinary text edits and how it allows an author to override default edits. The synthetic observer establishes actual behavior for this adapter. Other editing environments, composition and rich editors need their own evaluation. [W3C Input Events working draft](https://www.w3.org/TR/input-events-2/)

A host can cancel the default edit after applying the expected insertion itself. Treat this as direct success after verification. Avoid inserting or copying again. Isolate the smallest change to the text-input adapter and preserve existing routing and non-veto behavior.

## Acceptance criteria

- With a plain textarea or text input that cancels without applying the request, one attempted insertion preserves the literal trigger and surrounding text. The existing clipboard fallback runs once in a controlled mock, with no fabricated direct success or extra input events.
- A host that cancels and writes the expected value succeeds directly, with no second value write or clipboard fallback. Check the value and surrounding text in a browser fixture.
- Ordinary direct insertion still replaces the intended token and preserves surrounding text. An explicit copy operation respects the host's cancellation of command cleanup.
- Browser fixtures and focused insertion tests verify outcomes independently. Isolate profiles and mock clipboard writes where necessary. Package build and existing browser smoke checks pass. Revert the implementation if the criteria fail.

## Results and decision

**Accepted** at `977dba0`. The text adapter now inspects the proposed edit's cancellation. It recognizes an exact host-applied result as direct success and avoids a second set. A canceled edit that left the draft unchanged takes the existing clipboard fallback.

In the actual Chromium palette, the blocked case kept the trigger, prefix and suffix and made one mocked clipboard write. The allowed and host-applied cases both inserted and made zero clipboard writes. Independent Chromium adapter cases improved from **4/16 to 16/16** across textarea and input, veto, host handled, changed host value and explicit-copy command cleanup. Independent probes counted one beforeinput per action and verified there was no extra write or edit event. The isolated candidate passed typecheck, 175 unit tests, 12 Chromium smoke tests, 28 targeted checks, build and package validation. Four optional IndexedDB cases were skipped by the root test run. [Palette outcomes](../evaluations/insertion-veto-v1/candidate.json) · [Independent outcomes](../evaluations/insertion-veto-v1/independent.json)

## Learning and boundary

Default prevention can signal either a refusal or host ownership of the edit. Verify the actual value and count writes and notifications before choosing direct success or fallback. Rich editors and clipboard failure reporting retain their existing behavior and need separate experiments.
