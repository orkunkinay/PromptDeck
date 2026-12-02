# 067. Keep prompt insertion outside locked regions of an editable document

Accepted after verifying locked text and wrapper structure separately from legitimate nested editing.

## Evidence and hypothesis

A headless browser fixture seeded a command inside a connected `contenteditable=false` span. Trusted click, ArrowRight and Enter left the parent editor active and changed the locked span's text to the prompt body. PromptDeck consumed Enter and sent a usage request. The same host-only journey preserved the locked text and delivered Enter. Two additional setup paths reproduced the text change after placing the selection in the locked element. Fresh ordinary typing reached the outer editor, and inherited and explicitly re-enabled editing controls worked. The fixture used the production content bundle and mocked runtime receipts. [Discovery](../evaluations/editable-island-discovery-v1/)

An editable parent can contain a region whose text the page protects from editing. PromptDeck should recognize commands and replace ranges only where the editor permits those effects. Use the native editing state and preserve correctly editable descendants. A root-level editability check alone cannot protect text inside a locked child. [HTML editing hosts](https://html.spec.whatwg.org/multipage/interaction.html#editing-apis) · [DOM range boundary rules](https://dom.spec.whatwg.org/#dom-range-intersectsnode)

A ProseMirror integrator reported arrow-key selection behavior around a noneditable node view. Lexical's reconciler maintains editable boundary anchors around some noneditable decorators. These adjacent examples support testing normal cursor movement and range adjacency as separate concerns. They do not estimate PromptDeck incidence. [ProseMirror report](https://github.com/ProseMirror/prosemirror/issues/553) · [Lexical reconciler source](https://github.com/facebook/lexical/blob/main/packages/lexical/src/LexicalReconciler.ts)

## Challenge and validation

Freeze the existing locked-focused target and trusted outer-caret paths. Require exact locked node identity, markup and text, no extension input, usage or implicit clipboard, and ordinary host key delivery for a rejected command. Compare a host-only journey. Keep ordinary inherited and plaintext-only editing, re-enabled nested editing and legitimate typed commands before or after a locked neighbor. An endpoint-only test could miss a locked node between editable endpoints. Challenge a covered interior and an adjacent boundary separately.

Verify the insertion path separately if a host changes the relevant descendant before applying a command while the root remains editable. Observe the proposal, original or newer host selection, actual input and usage. Preserve writable rich editor, deliberate clipboard and opaque routes in their existing guarded fixtures. Keep semantic lookup and mutation in the same coordinate space. Minimize product changes until measurements make the necessary scope explicit. Use isolated headless profiles and report synthetic results separately from natural human prevalence.

## Frozen before-state

The corrected fixed baseline scored 6/9 groups and 45/60 checks on `72dcbbd`. All six legitimate writable controls pass. Three locked commands change the connected locked node, consume the key and send one usage request. Matching host-only actions leave the locked nodes intact. Two earlier comparison attempts remain available. Chromium removed an intended trailing space from the after-neighbor fixture during native typing, so a punctuated delimiter was preflighted and frozen before the matched run.

The initial independent actual MV3 suite scored 0/6, including four misleading positive misses. Chromium's normal insertion produced a trusted native input and a separate extension input notification. The original predicate counted both as separate writes despite one exact body and one persisted use. One fixture also exposed native leading-space normalization. The calibrated paired suite scores 4/6 with all compatible controls passing. A command spanning a false interior node still mutates and persists one use. A descendant-only lock during beforeinput corrupts the editor's newer range and attempts guarded clipboard fallback. Its saved usage stays unchanged. [Fixed baseline](../evaluations/editable-island-v1/fixed/) · [Independent baseline](../evaluations/editable-island-v1/independent/)

## First candidate and structural challenge

The first candidate scored 9/9 and 60/60 fixed, plus 6/6 independently. Both overlapping text and locked descendants that changed during beforeinput stayed exact. A separate two-case actual MV3 holdout challenged a fully covered locked wrapper containing only an explicitly writable child. The first candidate checked locked leaf content, so the ready replacement still removed the wrapper and recorded a use. Both builds scored 1/2 on that holdout. Direct native editing within the re-enabled child succeeded. The revised behavior must protect the wrapper's structural boundary while retaining legitimate editing confined to its child. [Structural comparison](../evaluations/editable-island-v1/structural/results-first.md)

## Results and decision

The final fixed suite passes 9/9 groups and 60/60 checks, compared with 6/9 and 45/60. The independent actual MV3 suite passes 6/6, compared with 4/6. The structural holdout moves from 1/2 to 2/2. A replacement crossing the whole locked wrapper leaves both nodes, the draft and selection exact. Enter reaches the host, with no extension input, clipboard request or stored usage. The nested re-enabled control still inserts once and records a use. The dynamic lock case preserves the host's newer backward selection and reports no insertion.

Commit `3958d19` checks the range before taking keys and at mutation boundaries. It retains the serialized text coordinates, maps a replacement's start toward its writable side at an exact boundary and checks native DOM selection directly when there is no explicit replacement range. The final package matches the exact tested bytes. Existing root editability, clipboard, veto, startup and pending checks pass. The v1 retrieval miss and eight optional IndexedDB unit skips remain recorded.

The first concurrent credential regression run scored 10/12. Two writable controls had no visible palette at their fixed attempt time. Paired isolated replay with the unchanged observer scored 12/12 on both exact builds. The original result remains in the regression receipt. The cause was unmeasured in the concurrent run. These are synthetic Chromium observations, including actual MV3 saved usage. Third-party editor implementation behavior and natural workflow frequency remain unmeasured.

[Integrated regression receipt](../evaluations/editable-island-v1/integrated-verification.json) · [Independent comparison](../evaluations/editable-island-v1/independent/final-review.md) · [Structural final review](../evaluations/editable-island-v1/structural/results-revised.md)
