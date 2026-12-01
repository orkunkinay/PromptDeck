# 003. Recover keyboard focus from an empty palette

## Preregistered hypothesis

When a loaded palette has no matching prompt, Tab and Shift+Tab should dismiss it and move focus through the page normally. The visible hint should name the recovery actions. Keep Enter guarded while the palette is open because a host composer may submit the literal trigger as a message.

## Baseline and challenge

On c231d5c, a built extension in a fresh Chromium profile showed “No matching prompt” for `;;zzzzzz`. Tab and Shift+Tab both left focus trapped in the textarea and the palette open. The hint read “Enter insert”, although no prompt was available. Enter was consumed with zero calls to a synthetic host submission handler. Escape dismissed the palette, and Tab with `;;paper` inserted the matching prompt.

This experiment intentionally targets focus recovery. Allowing Enter through on a miss would expose users to accidental submission of command text. Users can dismiss with Escape before explicitly invoking host Enter behavior. A pending first library load has no verified result count and must retain existing handling.

## Acceptance criteria

- For a loaded miss, one Tab moves focus to the next page control and one Shift+Tab moves to the previous control. Both dismiss the palette and preserve the typed query.
- The miss hint offers Escape dismissal and Tab navigation. Matching result hints continue to describe insertion/copy behavior.
- Enter on an open miss stays consumed with no host submission, inserted text or clipboard write. Escape still dismisses.
- Matching Enter/Tab insertion and initial-loading, composition, error and clipboard-fallback behavior retain their existing guard boundaries.
- Targeted controller regressions, typecheck, production build and browser smoke tests pass. An independent reviewer must reproduce focus and host behavior before acceptance.

Validation uses an isolated local HTML fixture with controls immediately before and after a textarea, a host key handler that counts Enter submissions and fresh synthetic extension storage. Record raw events and state, then check the same fixed fixture against baseline and candidate. The source change can be reversed independently if a focus or submission regression appears.
