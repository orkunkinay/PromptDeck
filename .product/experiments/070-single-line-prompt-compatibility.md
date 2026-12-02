# 070. Keep multiline prompts out of single-line native writes

Discovery and both before-state comparisons are complete. The first product candidate is in progress.

## Evidence and hypothesis

In exact accepted headless Chromium, text and search inputs accepted the extension's setter call but removed the prompt's line breaks. Each field changed, emitted an input notification carrying the original proposal, attempted the blocked copy paths and displayed copy failure. No outgoing use was recorded. A textarea preserved the line structure through its native LF normalization. A text field accepted a single-line body exactly. [Discovery](../evaluations/single-line-prompt-discovery-v1/) · [HTML text and search input states](https://html.spec.whatwg.org/multipage/input.html#text-(type=text)-state-and-search-state-(type=search))

Recognize the line incompatibility before a direct write. Keep the exact draft and provide a visible next action through existing palette feedback. Preserve deliberate copy of the full prompt and normal multiline textarea insertion. This should prevent a partially changed field and a misleading copy receipt when a person requests direct insertion.

## Challenge and validation

Native value normalization is an input capability rather than an error after a committed insertion. A later outcome check alone still leaves the mutated draft. Limit scope to observed line incompatibility. Preserve native textarea newline normalization, compatible single-line content, existing ordinary beforeinput veto, direct HTML editing and opaque clipboard routes.

Freeze ordinary text and search multiline attempts with exact draft/selection, no setter, input, usage or implicit clipboard, and actionable in-palette feedback. The following ordinary Tab should leave the field. Add a deliberately chosen clipboard control with the full prompt and established clipboard line-ending encoding, a multiline textarea control and a compatible single-line input. Independently test real saved usage and the existing insertion-choice path when feasible. Keep browser interactions inside owned headless profiles. Natural task frequency remains unknown.

## Frozen before-state

The corrected fixed suite passes 3/5 groups and 23/35 checks. Both blocked direct cases change the field and try the guarded clipboard paths. The initial observer timed out because a Copy action was requested before the existing Ask chooser was open. The original raw result remains. The calibrated observer uses the real choice flow and retains the same effects and decision criteria. Deliberate Copy retains the full CRLF transport and its existing trigger removal, with exact surrounding text and one use. The other compatible controls pass.

The independent actual MV3 suite passes 3/4 cases and 70/80 checks. Ask insertion into search strips the line breaks, changes the value and selection, emits an input notification and attempts guarded implicit copy. The subsequent Tab is consumed and saved usage stays zero. Deliberate Ask copy, native LF textarea and compatible text pass. [Fixed baseline](../evaluations/single-line-prompt-v1/fixed/) · [Independent baseline](../evaluations/single-line-prompt-v1/independent/baseline.md)
