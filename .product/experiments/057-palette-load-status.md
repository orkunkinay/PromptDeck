# 057. Show whether the palette is waiting, unavailable or empty

Accepted after narrow-layout and source refinements.

## Evidence and hypothesis

In four controlled headless journeys, a pending initial library read and a failed read showed the same “No matching prompt”, “Enter insert” and “0/0” text. A successful zero-result response changed only the key hint. A matching response recovered. Changing to another valid query successfully retried an initial failure. A later failed refresh preserved a ready match. The experiment ran the accepted O55 packaged content bytes, as confirmed by the integration SHA-256, with a test-only local callback mock. Natural failure frequency and human reactions remain unknown. [Discovery](../evaluations/palette-load-status-discovery-v1/) · [Accepted bundle identity](../evaluations/palette-hidden-controls-v1/integrated-verification.json)

Distinguish waiting, unavailable and confirmed zero results in the existing palette summary. Give a real retry action after the first failure and retain usable results and settings during reloads. This should help a person understand why they cannot insert yet and recover without changing their draft or guessing why a known prompt vanished. In W3C's status-message guidance, waiting, outcomes and errors are separate examples of information conveyed without taking focus. [W3C status-message guidance](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html)

## Challenge

The palette treats an empty initial collection as a completed search. It stores a transport error but leaves it out of the visible summary. Reuse the title and hint instead of adding a dialog, spinner, control or technical error. Use the existing keyboard retry path and preserve pending intent ownership. On refresh failure, retain last-known usable results and settings. A deliberate change to accessibility announcement behavior requires separate evidence. This trial measures visible text and its Chromium accessibility-tree representation.

## Criteria to freeze before implementation

1. During the first held response, the expanded or collapsed palette clearly identifies library waiting, without implying zero matches or offering a result action. During an initial failure, show a brief generic failure and a discoverable Enter retry. Hide speculative result counts in both states. Avoid exposing error payloads, drafts or unrelated content in status text.
2. Pressing the advertised Enter retry from initial failure only reloads. It transitions through waiting to a normal matching or confirmed empty outcome with the exact draft, caret and focus intact. Once a match is available, a separate insertion action inserts it. Preserve existing ownership for an insertion requested during the original pending load.
3. A successful zero-result response keeps normal Tab navigation and Escape dismissal. A ready matching search keeps its title, count, mode-specific key hint and positive insertion. During a failed refresh after readiness, the previously usable match and confirmed Ask setting remain usable. No side-effect, clipboard or usage request arises merely from showing status.
4. Run distinct fixed and independent comparisons against exact accepted and candidate content builds using explicit headless isolation, deterministic held/failing responses and safe positive controls. Verify actual DOM and a Chromium accessibility-tree sample, package and types, and the prior pending-intent and hidden-control gates. Human comprehension, screen-reader speech and prevalence remain outside the tested scope.

## Keyboard refinement holdout

After the first failure, the palette advertises Enter retry. Tab should leave the editor through normal focus navigation and dismiss the palette without creating a retry. Pressing Tab while a deliberate retry waits should also leave, and its late reply should preserve the original draft. Keep the original Tab insertion action during the first load as a positive control. Freeze this separate check before inspecting the candidate's behavior.

[Keyboard refinement](../evaluations/palette-load-status-v1/tab-recovery.mjs)

## Results and decision

The fixed headless suite improved from 0/6 cases and 36/49 checks to 6/6 and 49/49. The independent dark contenteditable suite improved from 1/4 to 4/4. Both observed truthful waiting and failure states, safe generic text, reload-only Enter retry and distinct successful zero results. The cached Ask mode survived a later failed refresh and retained its explicit Insert choice. The supplemental Tab comparison improved from 1/3 to 3/3. Failed and retrying Tab leave the editor and preserve the draft. An insertion requested during the original first load still inserts once.

The first candidate passed all three comparisons. Its narrow failure title was clipped at 375 CSS pixels. The final revision shortened it to “Load failed”, measured at 70 CSS pixels of scroll and client width. It also removed the obsolete error field, scoped the additional rendering to initial failure and retry, and moved protected input checks before retry. The unchanged fixed and independent comparisons and Tab holdout still pass. Relevant prior pending, hidden-control, Ask and protected-field regressions pass.

Commit `b5429fc` matches the independently tested content artifact. All palette measurements are synthetic headless results. The status trials use a controlled runtime callback and observe outgoing usage. Prior pending MV3 holdouts separately inspect persisted usage. Screen-reader speech, human comprehension and natural failure frequency remain unmeasured.

[Fixed before and after](../evaluations/palette-load-status-v1/) · [Independent final review](../evaluations/palette-load-status-v1/independent/final-review.md) · [Narrow failure screenshot](../evaluations/palette-load-status-v1/independent/final-failed.png) · [Integration receipt](../evaluations/palette-load-status-v1/integrated-verification.json)
