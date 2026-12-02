# 070. Keep multiline prompts out of single-line native writes

Accepted after confirming exact draft preservation, usable feedback and native Tab recovery.

## Evidence and hypothesis

In exact accepted headless Chromium, text and search inputs accepted the extension's setter call but removed the prompt's line breaks. Each field changed, emitted an input notification carrying the original proposal, attempted the blocked copy paths and displayed copy failure. No outgoing use was recorded. A textarea preserved the line structure through its native LF normalization. A text field accepted a single-line body exactly. [Discovery](../evaluations/single-line-prompt-discovery-v1/) · [HTML text and search input states](https://html.spec.whatwg.org/multipage/input.html#text-(type=text)-state-and-search-state-(type=search))

Recognize the line incompatibility before a direct write. Keep the exact draft and provide a visible next action through existing palette feedback. Preserve deliberate copy of the full prompt and normal multiline textarea insertion. This should prevent a partially changed field and a misleading copy receipt when a person requests direct insertion.

## Challenge and validation

Native value normalization is an input capability rather than an error after a committed insertion. A later outcome check alone still leaves the mutated draft. Limit scope to observed line incompatibility. Preserve native textarea newline normalization, compatible single-line content, existing ordinary beforeinput veto, direct HTML editing and opaque clipboard routes.

Freeze ordinary text and search multiline attempts with exact draft/selection, no setter, input, usage or implicit clipboard, and actionable in-palette feedback. The following ordinary Tab should leave the field. Add a deliberately chosen clipboard control with the full prompt and established clipboard line-ending encoding, a multiline textarea control and a compatible single-line input. Independently test real saved usage and the existing insertion-choice path when feasible. Keep browser interactions inside owned headless profiles. Natural task frequency remains unknown.

## Frozen before-state

The corrected fixed suite passes 3/5 groups and 23/35 checks. Both blocked direct cases change the field and try the guarded clipboard paths. The initial observer timed out because a Copy action was requested before the existing Ask chooser was open. The original raw result remains. The calibrated observer uses the real choice flow and retains the same effects and decision criteria. Deliberate Copy retains the full CRLF transport and its existing trigger removal, with exact surrounding text and one use. The other compatible controls pass.

The independent actual MV3 suite passes 3/4 cases and 70/80 checks. Ask insertion into search strips the line breaks, changes the value and selection, emits an input notification and attempts guarded implicit copy. The subsequent Tab is consumed and saved usage stays zero. Deliberate Ask copy, native LF textarea and compatible text pass. [Fixed baseline](../evaluations/single-line-prompt-v1/fixed/) · [Independent baseline](../evaluations/single-line-prompt-v1/independent/baseline.md)

## Results and decision

The integrated change in `7b163cd` identifies the line constraint before setting the field value or proposing an edit. It preserves the exact draft, presents the multiline-editing alternative and explicit copy shortcut in the existing palette, and returns the following Tab to the host. Deliberate copy still delivers the full logical body using the established CRLF plain-text encoding and retains the compatible surrounding text and stored use. Textarea newline normalization and compatible one-line insertion pass.

The fixed comparison improves from 3/5 and 23/35 checks to 5/5 and 35/35. The first candidate's raw 3/5 and 33/35 remains recorded. It used the word “multiline,” which the original matcher missed. Separately frozen static calibration leaves both baseline failures in place and recognizes the two captured candidate notices. The revised build passes the calibrated live observer. The unchanged independent actual MV3 suite improves from 3/4 and 70/80 to 4/4 and 80/80.

The first 375-pixel diagnostic clipped the title at 118 pixels of a 135-pixel text run. Shortening the secondary hint to the actual copy shortcut restored complete visibility. The final title and hint fit at 135 and 88 pixels respectively, remain frontmost and leave native Tab working. The diagnostic is separate from the four-case score.

The exact integrated package matches the tested candidate. Root typecheck, 258 unit tests and 10 scoped headless smoke cases pass. Clipboard, veto, protected fields, known email and locked-region checks retain their expected behavior. Eight optional IndexedDB unit cases remain skipped. VS Code validation was offline. Browser framework behavior and human prevalence remain unmeasured.

[Integrated checks](../evaluations/single-line-prompt-v1/integrated-verification.json) · [Independent review](../evaluations/single-line-prompt-v1/independent/independent-review.md)
