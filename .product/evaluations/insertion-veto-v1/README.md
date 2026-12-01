# Text input insertion veto

Run `node .product/evaluations/insertion-veto-v1/run.mjs ./dist` from this checkout with a built extension and Playwright Chromium. A localhost fixture has a textarea with a beforeinput observer. The extension performs its real keyboard insertion into synthetic text. The host either permits the edit, cancels it, or cancels and applies the expected value in its own handler.

The baseline successfully inserts in all three cases. In the cancellation-only case, the event observer saw default prevention and the extension still replaced the trigger. The fixture captures the original prefix and suffix and the presence of the command and prompt. It does not stand in for all third-party editors. [Baseline](baseline.json)

Use `node .product/evaluations/insertion-veto-v1/controlled-clipboard.mjs ./dist` to repeat the actual palette cases with clipboard calls instrumented inside PromptDeck's isolated execution context. The probe substitutes a local counter and disables the legacy clipboard path in that synthetic context. It records the clipboard action alongside the accepted or blocked DOM edit. It leaves the system clipboard untouched. [Candidate and controlled baseline](candidate.json)
