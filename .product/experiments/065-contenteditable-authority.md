# 065. Stop insertion when an HTML editor loses editability

Accepted after separately verifying mutation authority and host keyboard continuation.

## Evidence and hypothesis

A generic HTML editor became noneditable in its beforeinput handler without writing text. PromptDeck still replaced the command through its direct range path, emitted an actual input event and sent a usage request. A class-selected rich route preserved the text but changed selection and attempted the guarded clipboard paths. Changing the editor before a ready action also caused guarded clipboard attempts. Writable and ordinary veto controls behaved as expected. [Discovery](../evaluations/noneditable-content-discovery-v1/)

An insertion into a previously recognized editor should still require an editable target at dispatch and at the actual edit. A host transition can cancel that request without changing its draft or turning it into an implicit clipboard action. The HTML platform exposes current editability through `isContentEditable`, including inherited and plaintext-only contexts. [HTML editing APIs](https://html.spec.whatwg.org/multipage/interaction.html#contenteditable)

## Challenge

The generic fallback can mutate a DOM range even after native editability has changed. The rich path can select the replacement range before dispatch. Preserve the original selection when the fixture's host only changes editability and the extension alone changed the range. Reuse the existing stale action outcome and veto behavior. Keep observable HTML editing targets distinct from opaque editor integrations. Class-marker results are synthetic adapter coverage, with no claim about third-party frameworks.

Input Events distinguishes an editing proposal from the resulting edit. Record the synthetic beforeinput proposal separately from input and saved usage. The Selection API exposes directional anchor and focus endpoints. Compare those endpoints before restoring a temporary extension selection, so restoration cannot overwrite a newer host selection. [Input Events draft](https://w3c.github.io/input-events/#events-inputevents) · [Selection API working draft](https://www.w3.org/TR/selection-api/#dom-selection-setbaseandextent)

## Criteria to freeze before implementation

1. Open a palette in a known writable HTML editor. Change it to noneditable before the action and, separately, inside beforeinput without applying the requested text. Keep exact host text, selection and focus. Require no extension edit event, usage or implicit clipboard attempt. A beforeinput notification may still reach the host in the second case.
2. Verify both generic and class-selected routes with exact candidate artifacts. Include ordinary editable and plaintext-only positives where supported. Keep valid host-owned veto and applied insertion controls, existing clipboard outcomes and opaque fallback checks.
3. Preserve newer host changes when checking stale action effects. Confirm normal re-enable and deliberate insertion where useful. Regress readonly native text controls, retained startup intent and protected credentials. Use explicit isolated headless profiles, guarded clipboard and synthetic data.

## Frozen before-state

At accepted source `98a644d`, the fixed production-content comparison passed 4/8 groups and 55/64 predicates. Both ready-off targets attempted the established clipboard fallback. Generic beforeinput loss changed the draft and attempted direct insertion and usage. The rich loss case changed selection and attempted direct insertion and fallback. All four existing writable and veto controls passed.

The independent actual MV3 run passed 2/5 groups and 71/80 predicates. Generic beforeinput loss changed nested content and persisted usage. In the rich case the host's newer caret survived, but three guarded clipboard routes were attempted. Both ordinary editable controls inserted exact nested content with one persisted use. The raw baseline observers ran without faults or calibration.

[Fixed baseline](../evaluations/noneditable-content-v1/fixed/) · [Independent baseline](../evaluations/noneditable-content-v1/independent/baseline.md)

## First trial and independent keyboard challenge

The first candidate scored 8/8 fixed and 5/5 independently. A separate source review showed the existing controller could keep an open palette after a stale editability outcome. The frozen trusted-key comparison confirmed the consequence. The baseline consumed Enter and attempted clipboard fallback, then dismissed the palette. The first candidate prevented fallback, but kept the stale palette open and consumed both Enter and the following Tab. Both writable controls passed on both builds.

Require the first key after a ready target loses editability to reach the host, dismiss the command tied to that target and preserve native Tab navigation. Preserve the original edit, selection, usage and clipboard predicates and the writable controls. The initial supplemental observer installed its listener after production's stopImmediatePropagation and could not record the canceled key. The paired correction installs it before product startup and keeps the original predicates. The incomplete receipt remains available. [Paired keyboard challenge](../evaluations/noneditable-content-v1/independent/keyboard-authority/paired-review.md)

## Decision and learning

The integrated change in `72dcbbd` cancels direct insertion when a recognized HTML target no longer permits editing. It owns keyboard actions only while the captured target is eligible. When the host changes editability during beforeinput, the adapter restores the original directional selection only if the temporary extension selection still owns both endpoints. A newer host selection and exact draft remain intact.

Against the original baseline, the final fixed scores improved from 4/8 and 55/64 to 8/8 and 64/64. Independent MV3 moved from 2/5 and 71/80 to 5/5 and 80/80. The independent trusted-key comparison improved from 2/3 and 53/57 to 3/3 and 57/57, recovering the first candidate's 51/57 score. The first rejected key reaches the host and Tab moves to the next control. The measured invalidated actions produce no input, clipboard attempt or persisted use, and the writable controls retain their intended insertion behavior.

The exact integrated build matches the independently measured artifacts. Root typecheck, 258 unit tests, the package policy and 10 scoped headless smokes passed. Controlled clipboard, normal veto, protected inputs, known readonly fields, startup intent and pending-action regressions passed. Eight optional IndexedDB unit cases remained skipped. VS Code was built offline with unchanged compiled entries. The separate locked-child discovery concerns a still-writable root. Host-window activity and natural workflow frequency remain outside these synthetic observations.

[Integrated checks](../evaluations/noneditable-content-v1/integrated-verification.json) · [Independent acceptance](../evaluations/noneditable-content-v1/independent/independent-review.md) · [Locked child discovery](../evaluations/editable-island-discovery-v1/)
