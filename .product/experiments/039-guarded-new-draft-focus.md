# 039. Keep New scoped to the interaction that started it

Status: prepared. Baseline and product trial are unstarted. Product management owns the decision.

## Evidence and hypothesis

After keyboard activation of New in actual Chromium, focus fell to the document body. In the seed-library fixture the title took another 12 Tabs at 1280 px or seven at 640 and 375 px. A separate held-read probe found that a late New reply clears text typed in Search. If the user edits the existing prompt while New is pending, the same reply replaces those local fields with a fresh draft. The Changelog input can stay focused while its value and prompt change. Both probes used synthetic libraries and recorded exact saved state. Frequency is unknown. [Focus discovery](../evaluations/new-draft-focus-discovery-v1/), [Delayed New discovery](../evaluations/delayed-new-discovery-v1/)

Hypothesis. Keep the existing read of the current saved library to choose a default command. Let that New request install a stage only while the originating interaction still owns it. For an ordinary completed New, focus and select the new title once. Later navigation or editing should retain the user's context and supersede the pending New. This should remove the 7–12 extra Tabs in the measured journey and prevent both reproduced losses.

## Challenge and design boundary

Staging synchronously from the displayed list would avoid this wait. The existing manager test deliberately changes the runtime list after render and expects New to choose a fresh available command. Preserve that verified behavior for this trial. The atomic first Save still independently protects saved ownership. Mount-time autofocus would also affect editor mounts caused by ordinary selection or refresh. Restrict focus to the specific stage installed by an explicit New action and leave later input where the user put it.

Keep the existing local stage, exact cancel and discard confirmations, Save, storage schema, version history and browser layout. Preserve the first-Save rule and compare using the last accepted build after 038. No dependency or service is needed. Selection and typing count as superseding actions even when the same input DOM node survives. A request guard that checks focus alone cannot pass.

## Fixed outcomes before product edits

1. Native keyboard activation from the sidebar at 1280, 640 and 375 px. After New settles, the new title is focused and the entire placeholder is selected. The next actual typed text replaces it exactly, with zero extra Tab or click and zero writes. The full title must be visible and center-hit-testable at 375 px. Saved records remain exact.
2. Pointer sidebar activation and actual empty-library New, including keyboard and pointer activation of the central action. One stage opens, title accepts the same immediate typing, and nothing is saved until Save.
3. Hold only the New request's actual list reply. With no later action, its one release opens one stage and hands off focus once. With later Search focus and typing, the exact Search value, selection and active element survive release. No stage replaces the current editor. With actual changes in the old editor, preserve its exact title, body, aliases and Changelog, plus the active field and selection. The next keystroke continues editing the same field on the same prompt. Saved rows remain exact and the superseded operation performs no write.
4. While New is held, navigate to another saved prompt using the sidebar. Release preserves that selection and the user's focus. After each supersession, an explicit fresh New still works. No automatically replayed stage or write.
5. Cancel New from a dirty unsaved stage through the existing native confirmation. The same fields remain and no New read or write is sent. If a New read fails while a saved editor is open, retain its fields and selection, show failure and perform no title handoff.
6. The latest-runtime-list control still chooses a suggested command based on records saved after the manager first loaded. First Save keeps its existing guarded write and version behavior. A subsequent Save, passive refresh or ordinary prompt selection performs no repeat title handoff.

Use a disposable Chromium extension profile and exact tracked build. Hold and fail only the matching native callback/Promise reply, with transport preflight and positive controls. Record input target, value, caret and selection direction where supported, pane and viewport bounds, stored payloads, and read/write counts. Separate injected transitions from normal keyboard and pointer observations. Freeze runner and fixtures before the first candidate. Independently exercise later focus, exact edit ownership, a fresh retry and the O33/O36/O37 controls. Accept only when the complete fixed and independent checks pass. Revert the scoped change if needed. Geometry and interaction counts are synthetic evidence. They do not measure user frequency, satisfaction, touch keyboard behavior or screen-reader performance.

W3C describes logical focus order. The HTML Standard documents focus scrolling and native autofocus yielding when the user has started typing. These inform the handoff design. The actual browser probes establish the product failure. [W3C focus order](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html), [HTML focus management](https://html.spec.whatwg.org/multipage/interaction.html#focus-management-apis), [HTML autofocus](https://html.spec.whatwg.org/multipage/interaction.html#the-autofocus-attribute)
