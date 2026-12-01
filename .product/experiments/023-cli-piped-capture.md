# 023 — Preserve piped text when creating a prompt

Status: preregistered baseline; no production edits.

## Hypothesis and evidence

A user captures a useful multiline instruction with `producer | promptdeck add /capture`, receives Added/status 0, but later reuses an empty prompt. Actual packaged CLI reproduces this. `--file -` already works, so this is a narrow missing capture transition, not a reason to add a capture daemon or clipboard history. The existing read-content helper reads stdin only for explicit `--file -`; core defaults missing content to empty.

Hypothesis: when add has no explicit content/file/editor source and stdin is non-TTY, reading that input preserves the intended capture while leaving explicit authoring contracts intact. This offers more immediate demonstrated user-task value than speculative further backup hardening. Frequency and strategic demand remain unverified.

Frozen [suite](../evaluations/cli-piped-capture-v1/README.md), [subprocess baseline](../evaluations/cli-piped-capture-v1/baseline.json), [synthetic interactive baseline](../evaluations/cli-piped-capture-v1/interactive-baseline.json). Revision `21ebaea8599f8e36bf69cfb00fa679cfdeb7b500`. Nine packaged scenarios and four synthetic IO cases; no native terminal/editor or clipboard. Existing CLI tests cover explicit --file -, not bare pipeline capture.

## Fixed acceptance policy

- Bare add with non-TTY input and no source/editor reads stdin once and stores exactly those bytes as initial version content. Unicode punctuation, multiline text, trailing newline and whitespace-only input must survive unchanged. No trimming or printing-based content oracle.
- Explicit --file - continues reading once. Explicit --content (including empty string) and ordinary --file take precedence over available stdin and must not consume it. Conflicting --content/--file remains status 1 with useful existing message, without adding the command.
- Empty pipe and explicit empty stdin retain current empty-prompt/status 0 behavior. TTY no-source retains empty-prompt/status 0 and never reads stdin. These are observed compatibility boundaries; do not claim user preference or a documented intentional-empty requirement. Changing empty validation is a separate experiment.
- --edit/-e must never consume stdin, whether TTY or non-TTY. Existing save and cancellation status/messages remain; a cancelled editor creates no capture. Synthetic throwing stdin IO must remain uncalled in these controls. Do not add a --editor flag.
- An implicit stdin read failure must report nonzero/useful error without creating the requested prompt. Add an independent holdout for this and for Unicode with no trailing newline. Do not overwrite existing commands on capture failure; preserve collision rejection and local library ownership.
- Add-only scope. No changes to edit metadata semantics, print newline, search ranking, backup modes, clipboard, path selection, dependencies or data schema. Existing targeted CLI tests plus tracked technical gates and unchanged fixed v1 remain required. No supported code must read stdin eagerly before command/source validation.

Pass means every frozen case meets this policy, independent edge holdouts pass, and the reviewer confirms no TTY/editor hang or ignored source precedence. All real subprocess cases must complete under their existing five-second timeout; timing is a hang guard, not a performance claim. Reject/revise on silent discarded input, altered explicit sources, source consumption during editor flow or empty-authoring incompatibility. Revert scoped product changes on failure; retain frozen evidence. Independent review is required before acceptance; root owns ledger.

## Adjacent workflows and limits

Primary docs accessed 2026-12-01: [Raycast clipboard actions](https://manual.raycast.com/clipboard-history) expose Save as Snippet, showing an explicit captured-item-to-reuse transition; [VS Code snippets](https://code.visualstudio.com/docs/editing/userdefinedsnippets) already provide editor-local reuse and selected-text variables; [Espanso matches](https://espanso.org/docs/matches/basics/) provide local trigger/replacement files. These contextual product facts do not establish PromptDeck demand or justify clipboard monitoring. A later synthetic end-to-end browser/file/VS Code journey should test practical switching value; do not infer adoption from this correctness repair.

Effort small; confidence high in mechanism, prevalence unknown, regression risk low/moderate around source precedence and blocking. Stopping rule: one bounded implementation plus independent review; if preserving no-source compatibility requires broader CLI redesign, reject/defer rather than expand scope.
