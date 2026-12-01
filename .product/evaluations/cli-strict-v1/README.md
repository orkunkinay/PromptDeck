# CLI strict evaluation v1

Run `node .product/evaluations/cli-strict-v1/run.mjs "$PWD" /tmp/strict-result.json` after installing the repository's existing dependencies. The runner bundles the tracked CLI entry point in a temporary directory, creates an isolated synthetic file library and removes it afterward. Print scenarios use real subprocesses. Copy scenarios invoke the same argument parser and command handler with a mocked clipboard, preserving the system clipboard.

The 18 fixed cases cover missing, partial, complete and explicitly empty required values, an empty values object, default/optional metadata, plain prompts, raw output, malformed syntax, variants and historical versions. Each case checks exact output and exit code. Missing values check diagnostic text. Copy cases also check the number of clipboard writes and that usage changes only on success.

The result records the source revision, CLI source checksum, scenario checksum, Node version and time. Keep the same scenario checksum for a before/after comparison. A successful runner exit means the infrastructure completed. Inspect per-scenario results, including documented baseline failures, before judging a product experiment.

These are synthetic outcomes. They do not measure user adoption, discoverability, retention, clipboard integration with a native app, or human completion time.

For the shared compiler's browser boundary, run `node .product/evaluations/cli-strict-v1/browser-metadata.mjs ./dist ordinary` against each built extension. It compares first-save and subsequent-save placeholder defaults after a reload. Run the revised build with `all` to include object-property names. [Session verification](../../rsi/session-002-verification.json)

The [first candidate](first-candidate.json) passed the original cases before the separate supported-name challenge found a compiler issue. Run `node .product/evaluations/cli-strict-v1/prototype-holdouts.mjs "$PWD" /tmp/variable-keys.json` to check the seven added subprocess cases for `constructor`, `toString` and `__proto__`. Their baseline is the first candidate, with 2/7 passing. The final implementation passes 7/7 and retains 18/18 in the original suite. These additional cases preserve the original fixed scenarios and their hash.
