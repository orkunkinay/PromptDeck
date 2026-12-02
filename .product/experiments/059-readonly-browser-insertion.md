# 059. Respect a form field that becomes readonly

Discovery is complete. The fixed comparison and product trial are unstarted.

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
