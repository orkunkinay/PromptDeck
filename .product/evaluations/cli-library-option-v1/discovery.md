# Explicit CLI library target can silently fall back

Status — discovery only. No product change is included.

## Verified observation

The packaged CLI built from `d8b16ffb1cf5e508b309ef9d6bc8ef9f7dcc9714` accepts an explicit `--library` with a missing or empty value. It then performs the operation against the environment-selected fallback library. The synthetic deletion cases return status 0, empty stdout and `Removed /victim (victim).` on stderr. The fallback's saved record disappears.

The positive controls delete the record only from the explicitly named library. Omitting `--library` deliberately selects the environment fallback. The argument parser supports an equals-form filename beginning with a dash. These controls verify that the observer distinguishes the selected destination and the wrong destination.

| Argument suffix after `rm /victim` | Changed synthetic file | Status |
| --- | --- | --- |
| `--library "$FIXTURE/explicit.json" --yes` | `explicit.json` | 0 |
| `--library="$FIXTURE/explicit.json" --yes` | `explicit.json` | 0 |
| `--yes` | `fallback.json` | 0 |
| `--library=-named-library.json --yes` | `-named-library.json` | 0 |
| `--library -named-library.json --yes` | `fallback.json` | 0 |
| `--yes --library` | `fallback.json` | 0 |
| `--library --yes` | `fallback.json` | 0 |
| `--library '' --yes` | `fallback.json` | 0 |
| `--library= --yes` | `fallback.json` | 0 |
| `--library "$FIXTURE/explicit.json" --library "$FIXTURE/second.json" --yes` | `second.json` | 0 |
| `--library "$FIXTURE/explicit.json" --library --yes` | `fallback.json` | 0 |
| `--library --library "$FIXTURE/explicit.json" --yes` | `explicit.json` | 0 |
| `--library= --library "$FIXTURE/explicit.json" --yes` | `explicit.json` | 0 |

The last supplied option currently wins, including when it overwrites a valid target with a missing value. A missing or empty target on a first-use `add` also creates the fallback library and acknowledges a new prompt. The first-use cases are recorded separately from deletion.

## Controlled environment and reproduction

All records are synthetic. Every case has its own temporary working directory. The environment explicitly sets `PROMPTDECK_LIBRARY="$FIXTURE/fallback.json"`, which takes priority over other data-directory settings. Four valid one-record fixtures distinguish fallback, explicit, second and dash-prefixed filenames. Every child process receives explicit stdin bytes and has a ten-second limit. No interactive terminal, native UI or clipboard command is used.

Run from the repository root after dependencies are installed.

```sh
node .product/evaluations/cli-library-option-v1/probe.mjs . d8b16ffb1cf5e508b309ef9d6bc8ef9f7dcc9714 /tmp/cli-library-option-result.json
```

The probe archives the specified tracked revision into a fresh temporary source directory and invokes its normal `scripts/build-cli.mjs`. It reuses installed dependency files through a symlink. It records command arguments, stdin, exit status, stdout, stderr and complete before/after library bytes with SHA-256 hashes. Temporary absolute prefixes in arguments and output become `${TEMP}`. Library snapshot bytes are unchanged. The probe removes its own temporary tree after completion. [Portable probe](probe.mjs) · [Baseline receipts and snapshots](baseline.json)

## Mechanism and scope

The parser represents a non-boolean option without a following acceptable value as boolean `true`. `flagString` then returns `undefined`. An empty supplied string also reaches the default IO factory, whose truthiness check chooses the default library. The code therefore loses the distinction between an omitted target and an explicitly invalid target. [Argument parser](../../../src/cli/args.ts) · [CLI library construction and default IO](../../../src/cli/run.ts)

This affects people using the CLI with multiple libraries or shell-provided target variables. Population frequency is unknown. A quoted empty shell variable and an omitted value are plausible triggers. The reproduced loss concerns a controlled malformed invocation and establishes no prevalence or actual user loss.

## Counter-hypotheses

- Empty overrides could be an intentional shorthand for the environment default. The current help describes `--library <path>` and does not describe that shorthand. Omission already exposes the fallback workflow.
- Last-wins repeated options can be useful in command wrappers. The tiny experiment can retain that effective-target rule, including a later valid target overriding an earlier empty occurrence.
- A dash-prefixed filename can be intentional. The equals form already reaches the correct file. A clear error for the ambiguous separated form can preserve the working route.
- Broader argument-schema validation might address additional cases. The reproduced deletion can be stopped at the effective library-option boundary without redesigning every option.

## Tiny falsifiable next experiment

Hypothesis — rejecting an explicitly supplied effective `--library` value that is empty or not a string prevents fallback mutations while preserving supported destination selection.

Preregister missing-final, missing-before-flag, empty separated, empty equals and final-missing repeated cases. Each must return nonzero with an actionable target error before any library initialization or write. Existing files must remain byte-identical and first-use fallback paths must remain absent. Preserve omitted-option fallback, separated and equals valid targets, equals dash-prefixed filenames, and valid repeated last-wins behavior. Keep the earlier-invalid/later-valid cases visible as compatibility controls. Preserve legitimate nonempty filenames, including whitespace if the filesystem supports them.

Accept only after independent packaged-CLI verification compares every target's exact bytes and checks both failure receipts and positive writes. The separate content-source observation deserves its own decision and criteria. [Capture observation](capture-observation.md)
