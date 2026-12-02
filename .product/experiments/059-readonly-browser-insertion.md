# 059. Respect a form field that becomes readonly

Accepted after revising event ownership and legacy clipboard compatibility.

## Evidence and hypothesis

An actual packaged headless MV3 extension inserted text into a textarea that the page had made readonly. This happened both after the palette was ready and when Enter was already waiting for the first library reply. Both cases changed the exact draft and caret, emitted an insertion event and persisted one usage increment. The writable control inserted correctly. No clipboard attempts occurred. [Discovery and raw receipts](../evaluations/readonly-insertion-discovery-v1/)

A prompt insertion should respect the observable editability of its target when it executes. Cancelling a stale edit in a readonly native text control should preserve the draft and prevent implicit clipboard transfer or a successful usage record. The HTML standard describes readonly text controls as unavailable for user editing. Human frequency and outcomes remain unmeasured. [Textarea mutability](https://html.spec.whatwg.org/multipage/form-elements.html#attr-textarea-readonly)

## Challenge

The current controller treats readonly as an eligible text input, and the direct adapter calls the value setter. The state change can happen before the key, while the first library request is pending or inside a host beforeinput handler. Check the actual mutation boundary as well as the controller. A separate clipboard helper can still serve its explicitly chosen use. Recognise the observable native form-control contract while preserving the established behavior of writable controls and opaque hosts. Keep rich-editor and disabled-focus questions separate unless a tested shared change requires those controls.

## Criteria to freeze before implementation

1. In actual or production-content headless browser fixtures, open a palette in a writable form field and then switch it to readonly before the explicit action or while that action waits for the first library response. Preserve exact text, caret and host focus. Produce zero extension input events, usage and clipboard calls, and no false success receipt. Include at least one textarea and one input across the paired suites.
2. Challenge a host that switches a text control to readonly during beforeinput without writing replacement text. The event can reach the host, but the old edit cannot reach the value setter or turn into implicit clipboard transfer. Keep the ordinary writable, reopened-and-writable and host-owned veto controls. A valid separately chosen clipboard or opaque fallback control keeps its existing behavior in the isolated fixture.
3. Keep the same fixed and independent observers across accepted before and candidate builds. Regress O56 pending ownership, O57 ready and failed status, credential handling, controlled clipboard and existing editor-veto paths. Build and use temporary data with explicit headless settings. Actual owner app input, focus, profile or clipboard is outside the experiment.

## Unrelated event holdout

The candidate's input guard also runs for events from another control. Freeze a separate headless check before comparing the exact builds. A synthetic input or Enter event from a different readonly control should leave the focused writable draft and its palette intact. A later deliberate Enter in the focused control inserts once. Use a readonly change in the actual focused control as a blocked positive. Preserve the original fixed results separately.

[Unrelated event holdout](../evaluations/readonly-insertion-v2/foreign-event-holdout.mjs)

## Results and decision

The final fixed suite improved from 3/6 cases and 31/42 checks to 6/6 and 42/42. Its original observer scored 2/6 because it treated the existing writable veto fallback as a readonly rejection and counted the temporary clipboard field's setter as a host mutation. A separate calibration was frozen before candidate trials. It retained all eleven readonly failures and verified the established guarded veto routes. The original results remain available.

Actual MV3 holdouts improved from 0/4 groups and 42/68 checks to 4/4 and 68/68. The ready and pending readonly fields retain their exact drafts and carets. A host readonly transition in beforeinput emits that notification without an actual mutation, usage or implicit clipboard transfer. A fresh writable action after re-enabling inserts once and persists exactly one usage.

The first candidate passed both registered suites but dismissed the active writable palette on a different readonly field's event. The separate holdout improved from 1/3 to 3/3 after restricting dismissal to the focused field. A second candidate still failed the existing clipboard outcome suite at 0/6 and timed out in the rich-veto suite. Its focus listener reacted to the extension's temporary readonly clipboard field before restoring the real editor. Restoring the original focus-in behavior recovered controlled clipboard at 6/6 and rich veto at 8/8. The final readonly, unrelated-event, text veto, visible credential, pending and palette-status controls all pass.

Commit `145c576` matches the final tested content bytes. The trials measure synthetic native HTML text controls and controlled clipboard workflows. The independent MV3 receipts include actual saved usage. The experiment does not establish human frequency or the behavior of every opaque or rich editor.

[Calibrated fixed evaluation](../evaluations/readonly-insertion-v2/) · [Independent final review](../evaluations/readonly-browser-insertion-v1/independent/independent-review.md) · [Preserved clipboard failure](../evaluations/readonly-insertion-v2/legacy-clipboard-regression.json) · [Integration receipt](../evaluations/readonly-insertion-v2/integrated-verification.json)
