# 044. Preserve every entered native placeholder value

The fixed and independent scenarios are prepared. Their native baseline and product trial are deferred while native UI testing is stopped.

## Evidence and hypothesis

In the native VS Code picker, the actual input for `__proto__` accepted the typed value. The inserted text still contained `{{__proto__}}`. A mixed template filled ordinary and `constructor` placeholders while leaving `__proto__` unchanged. Strict packaged CLI rendered all four equivalent noncancel templates exactly. Ordinary native values and cancellation already worked. [Discovery](../evaluations/vscode-placeholder-values-discovery-v1/)

Use a value table with own entries for all supported placeholder names. An ordinary JavaScript object treats assignment to `__proto__` differently, while the shared compiler reads own entries. Reuse the established own-entry representation from the existing compiler. Keep the supported name grammar, saved template, prompt compiler, defaults, variable order and cancellation semantics.

## Criteria to freeze before implementation

1. Actual native ordinary, `constructor`, `__proto__` and mixed prompts receive their exact provided values in the real input boxes. Each successful Insert preserves surrounding text and selection behavior, inserts the exact resolved body and records one use. A repeated placeholder reuses the one input value. Closing or cancelling an input leaves the document and saved usage exact.
2. Independently verify the same entered value through the shared Search-to-insert action and the Copy action with a file-only recorder. Copy must produce one exact output and leave the document intact. Preserve existing positive variable defaults and ordinary empty or optional behavior. No change to the native required-empty-input policy is in scope.
3. The strict packaged CLI remains exact in its existing controls. Native target and readonly outcome checks, browser, unit, build, type and package gates pass. Use separate synthetic fixtures, exact built archives and live native input readback. No system clipboard, library migration, new dependency or human usage claim.
