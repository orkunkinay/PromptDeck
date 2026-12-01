# 016. Respect canceled edits in rich editors

## Preregistered hypothesis

The generic and rich contenteditable paths should stop their own text mutation when a host cancels the proposed beforeinput edit. A canceled edit already applied by the host should count as direct success. A cancellation without an applied edit should leave the draft unchanged and use the existing clipboard fallback if it succeeds.

## Baseline and challenge

Through the actual extension on localhost, both generic and class-marked rich contenteditable adapters replaced the trigger after the synthetic host canceled beforeinput without applying the edit. Allowed and host-handled controls inserted as expected and retained surrounding text. A class marker exercises adapter routing and does not emulate a particular third-party editor. [Fixed baseline](../evaluations/rich-insertion-veto-v1/)

Check verified host application before branching on a veto. A canceled request should stop both the execCommand path and the generic DOM fallback. Keep plain-input behavior from 013, existing direct/editor fallback for allowed events, and the current clipboard policy. If a selection was moved to propose an edit, restore the previous selection for an unapplied veto where the original range still exists.

## Acceptance criteria

- The fixed generic and rich veto fixtures keep the literal command and surrounding text. No extension DOM mutation, duplicate edit event or direct text command follows the veto.
- An allowed edit and a host-applied edit succeed in each adapter. The host-applied case makes no duplicate text mutation or fallback.
- Clipboard fallback runs once in a controlled mock for a rejected direct edit. Existing explicit copy and unaffected textarea behavior continue to work.
- An unapplied veto retains the original editor selection when it still exists, including a mid-text caret. Screen the resolved state rather than relying on a return label.
- Typecheck, focused insertion tests, production/package gates and the existing Chromium editor smoke tests pass. Independent review uses local fixtures, with native clipboard operations mocked. Revert if the registered behavior regresses.
