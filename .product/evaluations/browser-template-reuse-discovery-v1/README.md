# Browser template reuse contract discovery

The same authored portable template inserts raw `{{subject}}` in the browser, matching the browser manager's stated contract. A normal packaged CLI `print --exact` emits the same 64 raw bytes. The earlier hash-matched `print --strict --exact` measurement substitutes the saved default and emits 79 bytes. A variable-free control inserts the same literal body in the browser and strict CLI. These are mode observations on synthetic records, with no demonstrated contract violation or expectation about what people want. [Raw evidence](discovery.json) · [Exact provenance](provenance.json)

## Actual imported fixture and browser outcome

The fixture is the unchanged 13,909-byte [backup downloaded in the authored portability journey](../capture-portability-discovery-v1/downloaded-backup.json), SHA-256 `9119a97da0c834290fe472fdf044a34f5fec931b362f84165dababe8ce9ef530`. It was imported through the normal manager preview and Apply import action in a fresh headless MV3 profile. The imported prompt retains alias `/handoff-check`, two versions, v2 default and stored default `the portable research plan`.

The browser's actual palette resolves `;;handoff-check` and inserts the following saved v2 body.

```text
Review {{subject}} for missing assumptions.
Return two actions.
```

The raw output is 64 UTF-8 bytes including the final newline. The placeholder survives, despite its stored default. Surrounding text, editor focus and exact caret are retained. Actual durable usage increments 0→1 for this prompt. All saved authoring fields remain exact, including the variable definition. The field is an ordinary owned textarea.

The variable-free control was created through actual New, title, command, body and Save actions. Its cue `;;literal-local-step` inserts exact `State the next local step.` with a final newline and one saved use. The template's use count remains 1 while the control increases 0→1.

## Observed contract and CLI comparison

The actual manager says **This text is inserted exactly as saved. Placeholder tokens like {{paper_text}} are preserved.** Its Placeholders section says **They are not prompted for during insertion; they remain in the prompt text.** The saved default is visibly present in that same section. [Actual manager screenshot](browser-placeholder-contract.png)

The accepted README describes browser placeholder detection and stored metadata. Its CLI section documents `--var` and `--vars`, verbatim output without those flags, and `--strict` failure when required values remain unfilled. The VS Code section separately documents input boxes; no VS Code host was launched here. Exact accepted README lines and surrounding text are preserved in the raw receipt.

A fresh owned CLI library imported the exact original backup. Actual `print /handoff-check --exact` emitted the same 64 raw bytes as the browser. This confirms normal raw reuse is aligned across these two surfaces. The previous strict CLI output from the authored portability discovery is reused only after verifying the identical backup and packaged binary hashes. It emitted the following 79 bytes, with the final newline preserved.

```text
Review the portable research plan for missing assumptions.
Return two actions.
```

Thus the saved metadata remains portable while explicit strict compilation uses the default. This observation does not establish that all CLI modes substitute or that a browser default ought to substitute. The variable-free body was also created through actual CLI add, then printed with `--strict --exact`; it matched the 27-byte browser control exactly.

## Method and bounds

Eight contract/side-effect checks pass in one bounded run. Both browser insertions pass exact literal output, caret/focus, one persisted use, saved authoring and clipboard checks. There were no page errors, observer corrections or retries. This successful execution is not a product improvement score.

Source is accepted O70 `7b163cdc9a0c1051faf1f2dd5bae13e2d1bab229`, archive `/tmp/promptdeck-070-accepted-HELAnh`. Its content bundle is unchanged through O71. Actual runtime handlers, repository, import planning, palette and insertion ran normally. Main and isolated content-world clipboard barriers were installed before product code; zero attempts were observed. The CLI used an explicit owned library and an empty executable search path, with only import/add/print commands. No native app, physical keyboard/mouse/window control, authenticated browser, real user library, clipboard backend or provider website was used.

All owned headless Chromium contexts, profile/library files and loopback server closed and were removed. Fixture and source hashes, exact insertion values, actual saved counters and the guarded recorder are preserved. No human comprehension, natural frequency, expectation, satisfaction, adoption or timing result follows. No UI or feature recommendation is made.

```sh
node .product/evaluations/browser-template-reuse-discovery-v1/run.mjs SOURCE FULL_REVISION OUTPUT.json
```

The runner reads the prior committed synthetic backup and strict receipt, verifies their hashes, and creates `OUTPUT.json.artifacts/` for the manager screenshot. The source must contain built browser and tracked CLI artifacts.
