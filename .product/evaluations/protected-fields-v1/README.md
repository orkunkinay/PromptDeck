# Observable protected fields

Run `node .product/evaluations/protected-fields-v1/run.mjs ./dist` using a built extension and Playwright Chromium. The localhost fixture types only a synthetic trigger into a regular input, a password field, a revealed field with password autocomplete, a one-time code field and password fields in open and closed shadow roots. It records palette visibility and text preservation without choosing a prompt or writing to the clipboard.

The palette appeared in all six baseline cases. An independent event probe found that the browser exposes the password element in the path of an observable open-shadow event. A closed root exposes only its host, even where InputEvent data crosses the boundary. The protected-field candidate must distinguish its verified observable scope from this unresolved opaque case. [Baseline](baseline.json)

For the event and side-effect checks, run
`node .product/evaluations/protected-fields-v1/holdouts.mjs <extension-dist> <output-json>`.
The browser opens each fixture in a new document and instruments only the
isolated extension context. The visible case and extension observers distinguish
host-facing events, runtime messages and mock clipboard attempts. The original
independent comparison is retained alongside the later same-shadow focus holdout.

[Independent baseline](independent-baseline.json) ·
[First candidate](independent-first-candidate.json) ·
[First candidate with same-shadow holdout](holdout-first-candidate.json) ·
[Revised candidate](holdout-revised.json)
