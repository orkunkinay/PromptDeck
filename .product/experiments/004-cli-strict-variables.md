# 004. Enforce strict CLI rendering with no value arguments

## Preregistered hypothesis

When `--strict` explicitly requests a complete prompt, compile and validate the resolved prompt even if the caller supplies no `--var` or `--vars` arguments. Missing required values must stop print and copy before output or usage recording. Saved defaults and optional placeholders should resolve under the existing compiler rules.

## Baseline and challenge

At `c231d5c`, the packaged CLI printed `Review {{subject}}` with exit 0 for a synthetic `/strict-eval --strict` prompt without supplied values. The command help and README promise that strict output fails when required placeholders remain unfilled. The no-values fast path currently bypasses both compilation and missing-value validation.

The fixed synthetic suite passes 10/18 cases before implementation. Missing required variables in default, variant and historical-version content succeed incorrectly. Strict output with saved defaults and optional placeholders leaves raw tokens instead of using the compiler's defined substitutions. Non-strict raw output and explicit supplied-value behavior already work.

A smaller guard that only detects raw placeholders would ignore saved defaults, optional definitions, variants and the compiler's supported grammar. Reuse the compiler already used by explicit-value rendering. Keep raw output available through the existing non-strict path.

## Acceptance criteria

- All 18 fixed cases in [CLI strict v1](../evaluations/cli-strict-v1/) pass with unchanged scenario definitions and expectations.
- Packaged print exits 1 with empty stdout for missing, partially supplied or empty required variables, including variants and historical versions.
- Strict copy with missing required variables performs no clipboard write and records no usage. Successful copy records one use. The suite mocks the clipboard.
- Strict output resolves saved defaults and removes unresolved optional placeholders using existing compiler behavior. Complete explicit values and plain prompts continue succeeding.
- Non-strict commands without value arguments preserve their original literal prompt text. Malformed values keep their existing error.
- Focused CLI tests, typecheck and the tracked unit suite pass. Independent evaluation must exercise the final CLI entry point and challenge the acceptance criteria before a final decision.

## Smallest experiment and rollback

Pass strict mode into the existing compilation helper so it bypasses raw rendering only when values were supplied or strict mode was requested. Keep the changes within the tracked CLI and its regression tests. Revert the implementation commit if independent evidence fails the criteria. No storage migration or dependency is needed.

## Post-challenge preregistration

The first candidate `4cc2dc1` passed the frozen 18 cases and 17 independent subprocess cases. A separate product challenge found that the compiler reads inherited object properties as values for supported placeholder names `constructor`, `toString` and `__proto__`. The packaged first candidate emitted native function/object text with exit 0 under strict mode. Explicit `--var __proto__=safe` also emitted an object because assignment did not create an own value.

Revise the candidate before acceptance. Require own-property access for values and variable definitions, safe storage of user-supplied value names, and safe generation of variable-definition maps. The new [prototype-name holdout](../evaluations/cli-strict-v1/prototype-holdouts.mjs) adds seven fixed subprocess cases without changing the original 18. Missing inherited-name values must exit 1 with empty stdout. Explicit flags and JSON files must render these names exactly. Shared compiler tests must also reject inherited definitions as defaults and round-trip these supported variable names through metadata generation. Compare the first candidate and revision on both fixed sets. Preserve raw non-strict output and existing explicit-value semantics.
