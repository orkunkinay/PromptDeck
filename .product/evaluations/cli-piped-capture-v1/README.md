# CLI piped capture v1

Frozen synthetic evidence from tracked revision `21ebaea8599f8e36bf69cfb00fa679cfdeb7b500`, packaged in an isolated git archive. No user library, clipboard or native editor was used.

Run `node .product/evaluations/cli-piped-capture-v1/run.mjs <packaged-cli> <revision>` for nine real subprocess scenarios. Spawn stdin delivers the same bytes as `printf 'Review this change for correctness.\nKeep the author’s intent.\n' | promptdeck add /capture`. Each child has a five-second timeout. Stored content is read by exact command from the disposable file library; show output alone can fuzzy-resolve a seeded prompt when capture does not exist.

Run `node_modules/.bin/vite-node .product/evaluations/cli-piped-capture-v1/interactive.mjs <source-root> <revision>` for four synthetic CLI IO cases. This is not a native terminal/editor trial: its throwing stdin consumer proves interactive/no-source and editor paths do not attempt a read. Actual editor flag is `--edit` (or `-e`), not `--editor`.

Baseline: implicit nonempty and whitespace pipes report Added/status 0 but save empty content. Explicit `--file -` preserves Unicode/multiline/final-newline content. Inline/file sources override available stdin correctly. Explicit empty inline, empty pipe and explicit empty stdin all create empty prompts/status 0. Conflicting explicit sources return 1. Synthetic TTY/no-source creates an empty prompt/status 0 without reading stdin. Editor save works with TTY and non-TTY without reading stdin; editor cancellation returns 1 with `Editor exited without saving a prompt document.` and creates no capture prompt.

Total measurement cost is a few seconds; cold process startup varied under concurrent work, so no speed claim or timing threshold. README explicitly documents `--file -` and a git-diff pipe using it; help's shorter add description also mentions stdin. No documentation explicitly promises that bare pipelines are accepted or that bare empty prompts are intentional. Preserve observed empty-authoring behavior in this bounded experiment rather than imposing a new validation policy.

The first observer draft incorrectly read version content from show summaries and could confuse fuzzy fallback for a saved command. It was corrected before freezing baseline: exact persisted records are authoritative. Keep this lesson in candidate/independent checks. No claim about unconditional print newline is included.

Run `check.mjs <subprocess-json> <interactive-json>` using the script's full
path to apply the fixed decision assertions. A separate
`independent.mjs <built-source-root> <output-json>` uses both packaged CLI
and isolated CLI IO. A temporary OS PTY exercises the no-source terminal case.

[Asserted baseline](asserted-baseline.json) · [Asserted candidate](asserted-candidate.json) ·
[Independent baseline](independent-baseline.json) · [Independent candidate](independent-candidate.json)
