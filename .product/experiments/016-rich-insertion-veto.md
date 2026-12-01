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

## Post-challenge preregistration

The first rich-adapter candidate stopped the vetoed DOM edit and duplicate events. Real Chromium with isolated clipboard instrumentation passed four of eight full outcomes. In all veto cases, the text and event checks passed, but the selection was lost after the existing copy-event fallback selected and removed its temporary textarea. Explicit copy can lose the selection before its cleanup edit reaches the adapter.

Revise the temporary clipboard operation to retain the active element and the editor selection before selecting its textarea, then restore both after the temporary node is removed when the original nodes remain connected. Preserve the directional endpoints and existing clipboard-format and failure semantics. Keep the eight controlled scenarios fixed, and repeat the plain adapter and clipboard tests because this helper is shared. The rich and generic adapter guard remains as implemented.

The independent source challenge also demonstrated that the old verification heuristic could call a canceled host write successful when it merely contained the expected insertion and removed the trigger while altering surrounding text. Canceled edits now require the exact expected serialized content and a real change. The allowed branch retains its existing framework-normalization behavior. For preserve-command or selection-only requests, the expected string comes from the serialized selection captured before the event. A different host edit remains intact and receives the ordinary copy fallback.

The supported open-shadow route exposed another selection boundary. In two independent veto cases the field and clipboard outcomes were correct, but the fallback captured the shadow host as the active element and therefore failed to preserve the inner editor's focus and reversed selection. Use the existing deep-active-element helper for the same clipboard snapshot and restoration. Retain the failed observations and repeat the two cases alongside the passing normal-DOM checks.

## Results and decision

**Accepted after revision.** The rich and generic adapters first verify a canceled host edit against the exact expected serialized text. A vetoed request that was not applied stops before either editor API insertion or DOM mutation. It retains the host's current text and restores the original selection where the endpoints still exist. A verified host-owned edit returns directly without duplicate input/change events. The legacy clipboard helper restores its original focused element and directional selection, including the supported open-shadow editor route.

The fixed controlled palette scenarios improved from 2/8 on the baseline service to 4/8 on the first candidate and 8/8 on the revision. The first candidate's text and event guards worked, while the clipboard fallback lost the selection. Independent adapter checks improved from 4/18 to 14/18 to 18/18. A preserve-command and no-replacement-range supplement improved from 8/12 on the first candidate to 12/12. The open-shadow clipboard boundary improved from 0/2 before the deep-focus correction to 2/2. These are distinct scenario groups. [Controlled and independent observations](../evaluations/rich-insertion-veto-v1/)

Source commits are 2967359 for the adapter guard, 5726836 for exact canceled-result verification and legacy selection restoration, and 80d9b2e for the deep-focus capture. Typecheck and 25 focused insertion tests passed. The final isolated archive passed 190 unit tests, 12 Chromium smoke tests, typecheck, production build and package validation. Four optional IndexedDB cases were skipped. Frozen product scores were search 9/10, CLI 4/4 and browser 6/6, matching the prior checkpoint. Independent verification used an exact archive of the final source for all 32 adapter and shadow checks.

The experiments used synthetic local editors, a class marker for rich-route selection and controlled clipboard writes. They establish the tested contract without reproducing a particular third-party editor framework. Framework transforms that cancel an edit and produce a different normalized value conservatively take the clipboard fallback while retaining the host's edit. Closed shadow roots, native application paste behavior and clipboard failure reporting need separate evaluation.

## Learning

Evaluate the final resolved state after fallback. A correct early return can still lose the user's selection in a later clipboard helper. Preserve selection direction and test a noncollapsed selection across child nodes. Test canceled host writes that contain the requested text but alter surrounding content, because a permissive success heuristic can disguise an unrelated host edit. Reuse the same deep-active-element policy for cleanup that insertion uses for its target.
