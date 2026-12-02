# 067. Keep prompt insertion outside locked regions of an editable document

Discovery complete. The fixed and independent comparisons still need freezing against the accepted product state.

## Evidence and hypothesis

A headless browser fixture seeded a command inside a connected `contenteditable=false` span. Trusted click, ArrowRight and Enter left the parent editor active and changed the locked span's text to the prompt body. PromptDeck consumed Enter and sent a usage request. The same host-only journey preserved the locked text and delivered Enter. Two additional setup paths reproduced the text change after placing the selection in the locked element. Fresh ordinary typing reached the outer editor, and inherited and explicitly re-enabled editing controls worked. The fixture used the production content bundle and mocked runtime receipts. [Discovery](../evaluations/editable-island-discovery-v1/)

An editable parent can contain a region whose text the page protects from editing. PromptDeck should recognize commands and replace ranges only where the editor permits those effects. Use the native editing state and preserve correctly editable descendants. A root-level editability check alone cannot protect text inside a locked child. [HTML editing hosts](https://html.spec.whatwg.org/multipage/interaction.html#editing-apis) · [DOM range boundary rules](https://dom.spec.whatwg.org/#dom-range-intersectsnode)

## Challenge and validation

Freeze the existing locked-focused target and trusted outer-caret paths. Require exact locked node identity, markup and text, no extension input, usage or implicit clipboard, and ordinary host key delivery for a rejected command. Compare a host-only journey. Keep ordinary inherited and plaintext-only editing, re-enabled nested editing and legitimate typed commands before or after a locked neighbor. An endpoint-only test could miss a locked node between editable endpoints. Challenge a covered interior and an adjacent boundary separately.

Verify the insertion path separately if a host changes the relevant descendant before applying a command while the root remains editable. Observe the proposal, original or newer host selection, actual input and usage. Preserve writable rich editor, deliberate clipboard and opaque routes in their existing guarded fixtures. Keep semantic lookup and mutation in the same coordinate space. Minimize product changes until measurements make the necessary scope explicit. Use isolated headless profiles and report synthetic results separately from natural human prevalence.
