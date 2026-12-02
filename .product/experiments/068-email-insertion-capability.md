# 068. Check native email field capability before handling a prompt command

Discovery complete. The paired comparison and product trial are unstarted.

## Evidence and hypothesis

An actual headless browser prompt action wrote a valid synthetic address into `input[type=email]`. The platform then threw `InvalidStateError` on selection. PromptDeck reported a copy failure after three blocked clipboard routes. The field had changed without an input event or outgoing usage. A text input inserted the same address with exact selection, input and usage. A separate email fixture showed native newline removal before the same selection error. All data were synthetic. [Discovery](../evaluations/email-insertion-discovery-v1/)

The browser exposes email input values without the selection API required by PromptDeck's command insertion. Leave those fields to their host before automatic command handling and cancel a formerly eligible action if its input type changes before the write. This should prevent partial replacement and fallback caused by selection failure while preserving the existing editor and clipboard journeys. [HTML email input](<https://html.spec.whatwg.org/multipage/input.html#email-state-(type=email)>) · [Text selection API](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#dom-textarea/input-setselectionrange)

## Challenge and validation

A successful value assignment alone cannot establish ownership of a replacement when the caret is unavailable. A whole-field fallback would still need evidence that the person selected a prompt action with the expected range. Compare the smaller host-owned behavior. Prevent known email inputs from being reclassified as opaque editors. Protect field capability both before taking keys and at the final setter boundary. Existing explicit clipboard actions from eligible contexts, ordinary text controls and pages with genuinely opaque editors must retain their tested behavior. Keep generic single-line normalization separate unless it is necessary to this experiment.

Freeze actual trusted typing and host keys in an ordinary email field, exact draft and native form outcome, zero extension writes, clipboard attempts, false feedback or usage. Include a valid synthetic address as the selected body and an enabled positive with the same content. Challenge a focusable supported input that becomes email before a ready action or inside beforeinput. Record native type and exact effects separately from event delivery. Preserve text, search, readonly and protected-field controls and a real independent persisted-use comparison. Use owned headless browser profiles and blocked clipboard paths.
