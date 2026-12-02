# Separate opportunity in CLI dash-prefixed capture

Status — discovery only, separate from explicit library-target handling.

In the same clean packaged CLI, supplying a quoted bullet-list value after `--content` acknowledges an empty prompt. The parser treats any next token beginning with a dash, apart from a lone hyphen, as a flag boundary. The quoted text becomes an ignored positional argument. With explicitly empty stdin, `add` creates the prompt with empty content and reports success.

```sh
PROMPTDECK_LIBRARY="$FIXTURE/fallback.json" node "$BIN" add /captured --content '- Read the diff.
- Report defects.'
```

The exact intended body is retained by both existing alternatives.

```sh
PROMPTDECK_LIBRARY="$FIXTURE/fallback.json" node "$BIN" add /captured --content='- Read the diff.
- Report defects.'
printf '%s' '- Read the diff.
- Report defects.' | PROMPTDECK_LIBRARY="$FIXTURE/fallback.json" node "$BIN" add /captured
```

The probe runs equivalent subprocess arguments directly and supplies exact stdin bytes. The baseline includes successful equals and stdin controls, missing `--content`, missing `--file`, and deliberate `--content=`. All six return status 0. The equals and stdin controls store the full bullet list. The other four store empty content. Every case uses a separate synthetic library. [Probe](probe.mjs) · [Raw capture receipts](baseline.json)

People capturing Markdown instructions are a plausible affected persona. PromptDeck-specific frequency and demand are unknown. A counter-hypothesis is that requiring the equals form for dash-prefixed values is an acceptable CLI convention. Even under that interpretation, silent success with an empty saved body gives no recovery guidance. Intentionally empty content remains a supported input and should have a positive control.

A separate small experiment could either accept the supplied dash-prefixed content or reject the ambiguous invocation before creation with an equals-form example. Freeze the chosen contract before implementation. Require exact body round trips for equals, stdin, a lone hyphen and ordinary separate values. Require no saved prompt for a rejected missing or ambiguous source, while preserving explicit empty content. Broader unknown-option handling is a further research question.
