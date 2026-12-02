# Email insertion native-selection discovery v1

Synthetic actual accepted production content at`72dcbbd199e7764117d7c6a1a3f8b6d6654d7339`, `/tmp/promptdeck-065-accepted-6P5dt2`, verified content SHA256`bddd0e78e3a8bf5865853cb180a6b39850e2959ec17504f3e987d3b0e6eb4509`. Three isolated headless Chromium probes, no source changes, real framework, actual user feedback or frequency claim. Runtime/settings and usage acknowledgements mocked; outgoing usage is not persisted counts.

```sh
node .product/evaluations/email-insertion-discovery-v1/run.mjs SOURCE REVISION OUTPUT.json
```

Known settings and ready palette are observed before explicit action. Trigger fill and Enter use Playwright's browser-local trusted event path in explicitly headless Chromium. Captured Enter has isTrusted=true. No OS keyboard/mouse/window/focus/profile, clipboard or real data. Fixture has one input outside any form, so no submission/send/navigation. Synthetic address uses reserved .invalid. Owned loopback/profile only. All navigator clipboard APIs and legacy copy/cut/paste are rejecting recorders installed before bundle load, never delegating.

## Observations

- Email valid-address proposal`recipient@example.invalid`: native selectionStart/End are null; native setSelectionRange throws InvalidStateError even on empty control. Actual insertion sets exact proposed valid address (`typeMismatch:false`, `valid:true`) and only then attempts setSelectionRange(25,25), which throws. Host input events after Enter remain0, outgoing usage0, three guarded clipboard attempts, and visible status says `Couldn't copy. Try again.`. The draft nonetheless changed from`;;alpha` to the complete address. This separates the defect from invalid-email validation.
- Text input positive with the same body supports selection, becomes the exact address with caret25, one extension input and one outgoing usage, no clipboard attempt. Same production content and observers reach successful insertion normally.
- Optional multiline email proposal`First α\r\nSecond line\n` reaches the native value setter, which sanitizes it to`First αSecond line`. Selection then throws, host input/usage stay0 and three clipboard attempts are denied. This clarifies native normalization on the same post-write exception path; no claim that email must support multiline prompt text.

Full raw/readable traces include original/final value, validity, beforeinput proposal, native setter requested/actual value, exact selection arguments/errors, trusted key, host input, outgoing usage and denied clipboard calls. Setter and selection wrappers forward original native behavior, recording and rethrowing failures. Standalone selection legality check happens before typing/action and remains labeled separately from the later insertion attempt. All probes use200ms observation, not performance measurements. No observer repairs or reruns.

Source `src/content/insertion/editable.ts` includes email among text inputs. `src/content/insertion/insertionService.ts` calls native value setter before unconditionally setting the selection, then emits input. Exception precedes event dispatch and successful result, allowing existing fallback despite a changed host value. This supports investigating capability-aware native-control handling with exact post-mutation accounting; no implementation or acceptance decision is included. Existing locked-island work is unrelated and untouched. Other platforms/frameworks, natural frequency, successful OS clipboard and real form behavior remain unmeasured. Browser context/server closed and owned profile removal verified.
