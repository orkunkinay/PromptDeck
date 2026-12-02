# PromptDeck product memory

PromptDeck makes a useful piece of knowledge available at the moment someone needs it. It started as a browser command layer for prompts scattered across notes, documents and chats. Its durable promise is local reuse, user-controlled content, fast retrieval and dependable insertion in the tools people already use.

Protect local storage, user ownership, portability, backwards compatibility and the small set of permissions needed for those workflows. Keep normal use free of accounts, telemetry and servers. Strategy changes that materially depart from this promise require explicit approval.

## Read in this order

- Run `node scripts/product-rsi.mjs status` to locate the active phase, budgets and recent results.
- Read the active experiment in [experiments](experiments/) and its recorded evidence before working on that phase.
- Read [product intelligence](intelligence.md) for implementation facts, research, prioritised opportunities and resolved decisions.
- Use the [versioned evaluation suite](evaluations/v1/) for the current benchmark and persona journeys.
- Use the [browser journey probes](evaluations/browser-journeys-v1/) for draft refresh, popup and backup recovery.
- Use the [palette keyboard](evaluations/keyboard-recovery-v1/), [CLI strict](evaluations/cli-strict-v1/) and [backup access](evaluations/backup-access-v1/) suites for those specific journeys.
- Load only the relevant role skills in [project skills](../.agents/skills/).

The repository is the checkpoint. Commit evidence and validated changes in small units. After an interruption, verify the current branch, staged and unstaged changes, ledger, artifact revisions and prior action outcomes. Resume saved work on explicit request, with the first incomplete phase as the entry point. Verify the outcome of an uncertain action before deciding whether it needs doing.

## Decision ownership

Product management owns the hypothesis, score and final decision. Product research brings source-level evidence. UX research runs real interfaces with synthetic or consented data. Engineering implements and checks the smallest experiment. Independent evaluation reproduces the result and challenges the acceptance criteria and measurement validity. An implementer cannot be the only evaluator.

Treat interface observations, source facts, public feedback, hypotheses and speculation as distinct evidence. Synthetic outcomes describe the tested setup. Frequency, adoption, satisfaction and retention require separate evidence. Keep original benchmarks and success criteria available for comparison when adding coverage. Record conflicting observations with the platform, tool version and revision needed to reproduce them.

No background execution is implied by the ledger. A session has an explicit iteration and elapsed-time budget. Stop when a cutoff is reached, evidence is insufficient to justify the next change, or progress needs an external decision. Keep a resumable checkpoint. Record cost and token usage only when available. Review opportunity value against elapsed effort and distinguish additional confidence from user-facing improvement.

```sh
node scripts/product-rsi.mjs check
node scripts/product-rsi.mjs open 45 2
node scripts/product-rsi.mjs start 013-text-insertion-veto
node scripts/product-rsi.mjs advance remember .product/intelligence.md
node scripts/product-rsi.mjs status --json
```

Advance in the displayed order after completing each phase. Commit evidence before recording its checkpoint so the recorded revision can recover that version of the file. The decision phase also takes an outcome such as `accept` or `revise`. The repeat phase closes the iteration. Use `close "reason"` to end a session and retain any active phase. Resume it in a new explicitly opened session. See `--help` for usage accounting.

Direct ledger evidence supports up to 4 MiB per file. For a larger raw record, keep its committed revision, path and SHA-256 in a smaller receipt. The ledger verifies the smaller receipt's bytes. Verify its referenced raw record separately.

Run `check` after recovery to retrieve and verify historical evidence. For a lock left by an interrupted process, inspect the lock path and recorded process ID before clearing it. Confirm the process has stopped and verify the ledger before advancing.
