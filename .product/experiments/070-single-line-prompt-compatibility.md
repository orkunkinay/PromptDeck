# 070. Keep multiline prompts out of single-line native writes

Discovery complete. A controlled comparison is unstarted.

## Evidence and hypothesis

In exact accepted headless Chromium, text and search inputs accepted the extension's setter call but removed the prompt's line breaks. Each field changed, emitted an input notification carrying the original proposal, attempted the blocked copy paths and displayed copy failure. No outgoing use was recorded. A textarea preserved the line structure through its native LF normalization. A text field accepted a single-line body exactly. [Discovery](../evaluations/single-line-prompt-discovery-v1/) · [HTML text and search input states](https://html.spec.whatwg.org/multipage/input.html#text-(type=text)-state-and-search-state-(type=search))

Recognize the line incompatibility before a direct write. Keep the exact draft and provide a visible next action through existing palette feedback. Preserve deliberate copy of the full prompt and normal multiline textarea insertion. This should prevent a partially changed field and a misleading copy receipt when a person requests direct insertion.

## Challenge and validation

Native value normalization is an input capability rather than an error after a committed insertion. A later outcome check alone still leaves the mutated draft. Limit scope to observed line incompatibility. Preserve native textarea newline normalization, compatible single-line content, existing ordinary beforeinput veto, direct HTML editing and opaque clipboard routes.

Freeze ordinary text and search multiline attempts with exact draft/selection, no setter, input, usage or implicit clipboard, and actionable in-palette feedback. The following ordinary Tab should leave the field. Add a deliberately chosen clipboard control with the full prompt and established clipboard line-ending encoding, a multiline textarea control and a compatible single-line input. Independently test real saved usage and the existing insertion-choice path when feasible. Keep browser interactions inside owned headless profiles. Natural task frequency remains unknown.
