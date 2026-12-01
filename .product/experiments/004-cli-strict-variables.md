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

## Results and independent decision

**Accepted after revision.** The strict-rendering change is `4cc2dc1`, followed by supported-name correction `9ec5839`. Strict mode now uses the existing compiler even without value arguments. The compiler and CLI value collection treat supported names as explicit map keys.

| Synthetic evaluation | Baseline / first candidate | Final |
| --- | ---: | ---: |
| Original fixed CLI suite | 10/18 baseline | 18/18 |
| Independent original subprocess suite | 11/17 baseline | 17/17 |
| Added prototype-name subprocess suite | 2/7 first candidate | 7/7 |
| Independent expanded prototype and metadata suite | 8/25 first candidate | 25/25 |
| Independent actual CLI copy challenge | 4/10 first candidate | 10/10 |

The first candidate's original-suite pass was insufficient. The additional challenge demonstrated an inherited-property bug and triggered a revision before acceptance. The original 18 expectations stayed frozen. [Baseline](../evaluations/cli-strict-v1/baseline.json), [first candidate](../evaluations/cli-strict-v1/first-candidate.json), [final candidate](../evaluations/cli-strict-v1/candidate.json) and separate [prototype before](../evaluations/cli-strict-v1/prototype-before.json)/[after](../evaluations/cli-strict-v1/prototype-after.json) results retain that distinction.

Independent review exercised real CLI subprocesses. It used a temporary PATH-provided clipboard command to capture copies in files, preserving the system clipboard. Missing required fields caused no output, clipboard writes or usage increments. Valid copies emitted exact substitutions and incremented usage once. Saved default metadata for `__proto__` survived CLI editing and library round trips.

The clean tracked final build passed typecheck, 165 unit tests, 12 Chromium smoke tests, package policy and the CLI and VS Code builds. Four existing optional IndexedDB unit tests skipped. The unchanged product benchmark reported 9/10 search, 4/4 CLI and 6/6 browser scenarios. [Independent observations](../evaluations/cli-strict-v1/independent.json) · [Session verification](../rsi/session-002-verification.json)

## Learning and boundary

Exercise the full accepted placeholder grammar when changing a rendering entry point. Plain JavaScript objects contain inherited names that can appear to satisfy a missing-value check. Check value lookup, explicit input collection and metadata generation together. A values-only fix would still discard saved `__proto__` definitions on normalization.

These tests validate the supported placeholder grammar and synthetic local-file workflows. They do not establish native application paste behavior or user satisfaction. The protocol continues to reject required empty strings under the existing compiler rule, and non-strict no-value rendering retains literal templates.

A separate Chromium save-and-reload probe found that both source revisions drop the default when an ordinary placeholder is first added to the body. Editing an existing placeholder's default persisted on both. The final build also retained defaults for the newly supported object-property names when editing their existing metadata. The first-save loss is a separate manager opportunity.
