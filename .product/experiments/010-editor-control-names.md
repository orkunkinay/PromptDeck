# 010. Name the browser editor controls

## Preregistered hypothesis

The prompt and variant textareas and repeated placeholder controls should expose their purpose and row identity through Chromium's accessibility tree. Adding names tied to existing visual context lets a reader select the intended control without relying on position or a field's current value.

## Baseline and challenge

The synthetic Paper Reading Framework seed contains one prompt content textarea, one variant textarea and three placeholder rows. Chromium reports unnamed textareas and input-type selectors. Each of the three default inputs exposes the same generic placeholder text. Existing Tags, Description and Prompt title labels resolve correctly. [Baseline](../evaluations/editor-labels-v1/)

Adding visual labels everywhere would increase repeated copy in a dense editor. Keep the existing headings and row text. Use explicit programmatic names where the layout already conveys purpose. The experiment measures browser semantics and keyboard access. It cannot establish native screen-reader announcements or user comprehension. [W3C form labeling guidance](https://www.w3.org/WAI/tutorials/forms/labels/)

## Acceptance criteria

- The main textarea exposes Prompt content. Every variant textarea exposes a content name identifying its variant, including two variants with the same display name and distinct suffixes.
- Each placeholder input type and default input expose distinct names that identify the row token. Ordinary and object-property placeholder names remain editable. A blank default retains its accessible name.
- Positive controls Tags, Description and Prompt title remain reachable by their existing accessible names. The reviewed input tab order and behavior remain stable at desktop and narrow widths.
- Focused manager tests, typecheck, browser build and relevant synthetic UI checks pass. An independent review verifies names via the real browser rather than relying on source attributes.

## Smallest experiment and rollback

Change the missing browser editor names in place without reorganising the form or moving focus. Measure in an isolated extension profile using the original role/name observations and supplementary scopes for repeated rows. Reverse the label commit if it breaks authoring or the registered keyboard path.

## Results and decision

**Accepted** at `e1e84c9`. The main content field is announced as Prompt content in the browser accessibility representation. Each placeholder type and default field identifies its token, including blank defaults. Variant content identifies both name and suffix, so repeated names with different commands remain distinguishable.

In the fixed seed, all eight previously unnamed or generic fields now expose context-specific names. Independent browser checks improved from **6/18 to 18/18** on comparable cases at 1,280 and 640 pixels. Ten supplementary checks passed, including keyboard sequence, duplicate variant names, prototype-named placeholders, empty defaults and saving through reload. The three existing control names still resolve. Typecheck, nine focused manager checks, build and package validation passed. [Candidate and independent evidence](../evaluations/editor-labels-v1/)

## Learning and remaining boundary

An accessibility snapshot can show textbox content after a colon even when the field has no name. Check the role and name directly, and use repeated rows and blank values to challenge addressability. The measured semantics are from Chromium and do not measure native screen-reader speech or real-user completion.
