# Editable island discovery v1

Ten synthetic headless observations use the actual accepted O64 production content bundle at `98a644d7389a7d8805a1f0345d5b265fe37521d4`, content SHA-256 `bec50d56771f8be7d5aae62ec46385840144ef7346cef41ce3ad43bef5113bab`. The owned loopback fixture has an editable root containing a focusable inherited span, a focusable `contenteditable=false` span, or a re-enabled `contenteditable=true` span inside a false island. Runtime prompt/settings replies and usage acknowledgements are mocked. Usage observations count outgoing requests, without claiming persisted counters. [Final raw discovery](discovery.json)

The clipboard barrier is installed before loading the bundle. It records and blocks navigator read/write APIs, legacy copy/cut/paste commands and DOM clipboard events. All ten observations recorded zero clipboard attempts. Chromium launched with explicit `headless: true`, using an owned temporary profile. No native application, desktop control, device focus, authenticated browser, user data or OS clipboard was accessed. Every observed key event's browser `isTrusted` flag is retained. These are actual headless browser events on synthetic owned content.

## Direct observations

| Case | State before Enter | Observed Enter outcome |
| --- | --- | --- |
| Inherited trusted typing | Real typing places `;;alpha` in the inherited editable span. | Inserts `BODY_ALPHA`, one outgoing usage, host Enter consumed. |
| Re-enabled trusted typing | Inner span is editable despite a false ancestor. | Inserts exact body, one usage, consumed Enter. |
| Locked fresh trusted typing | Browser moves active editing to the outer root and types before the empty locked span. | Replaces the outer root command. The locked span stays empty and connected. This does not demonstrate typing into locked text. |
| Locked existing command, synthetic input | Fixture installs `;;alpha`, focuses the locked target and places a programmatic collapsed range at its end. A synthetic input event opens the palette. | Trusted Enter changes text inside the connected false span to `BODY_ALPHA`, consumes the host key and sends one usage. |
| Inherited/re-enabled existing command, synthetic input | Same setup/event observer on writable controls. | Exact insertion and one usage in both cases. |
| Locked existing command, trusted x keyup | Programmatic end selection and focus remain on the false target. Trusted x creates no native input/text change. Its keyup still recognizes the existing command. | Trusted Enter mutates the false span, consumes the key and sends one usage. |
| Locked existing command, actual click then x | Actual right-edge click puts active editing in the root. x is inserted after the false span, producing `;;alphax`. | Zero matching rows remain. Enter is consumed, with exact locked text, zero insertion/usage. This is a miss behavior observation, not locked-target insertion. |
| Locked existing command, actual click then ArrowRight | After the actual right-edge click and ArrowRight, active element is the root and the collapsed selection is after its locked child. Existing `;;alpha` opens the palette. | Trusted Enter changes text inside the connected false span to `BODY_ALPHA`, consumes the host key and sends one usage. |
| Same click/ArrowRight/Enter with the bundle omitted | Same synthetic markup and actual headless keys, root active after click. | Locked `;;alpha` stays exact, Enter reaches the host, zero usage and zero clipboard. |

The third mutation path uses actual browser click and keys after fixture preparation. It does not rely on the synthetic input event or the fixture's earlier selection location: the final selection is measured at the root offset after its locked child. The host-only comparison preserves locked text with the same actions. The setup still contains a deliberately seeded command in owned HTML; there is no claim that a person naturally typed that command into an uneditable island.

## Mechanism and boundaries

The exact accepted `isContentEditableElement` helper accepts a false target because `closest("[contenteditable='true']")` finds its outer root. `getActiveEditable` then returns that root. The raw snapshots record native false editability, the true ancestor, focused target and selection. Independently, when the actual root is active and its caret is after the false child, root serialization includes the child's command. The generic replacement range can reach inside that child and replace its text. The two paths share an observed locked-node mutation but have different active element and selection ownership.

No real rich-editor framework, shadow DOM, cross-frame layout or external site was exercised. The 100/200 ms waits bound observation after trigger and Enter; they are not responsiveness results or proof of future inactivity. This discovery reports outcomes and observer limitations without an implementation, acceptance threshold, prevalence estimate or human usability claim.

## Observer history and reproduction

The [first eight-case result](first-observer.json) correctly captured text mutation and host key delivery but sampled `defaultPrevented` in a queued microtask from window capture. Chromium ran that microtask before the later document capture listener, yielding false negatives for canceled keys. That field is invalid in the first artifact. Text, selection, trusted flags and outgoing requests remain raw evidence. [Original observer](run-first-observer.mjs)

The [nine-case observer](run-corrected-nine.mjs) measures final cancellation with a zero-delay timer after dispatch and adds the actual click/ArrowRight path. Its [raw result](corrected-nine.json) confirms consumed Enter and locked text mutation. The final runner adds the matching host-only scenario, retains the same target actions and mutation observations, and records target connectivity to distinguish live-node changes from changes to detached references. No product code was altered between the three observations. Every owned profile, browser context and loopback server closed and was removed.

```sh
node .product/evaluations/editable-island-discovery-v1/run.mjs SOURCE FULL_REVISION OUTPUT.json
```

[Provenance and replay hashes](provenance.json) preserve all three observers and raw records. The runner only reads the selected archive's production content bundle.
