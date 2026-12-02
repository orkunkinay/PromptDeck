# CLI deletion confirmation ownership v1

Seven fixed process scenarios for [048](../../experiments/048-cli-delete-confirmation-ownership.md), prepared before product implementation. The first baseline waits for accepted 047 source. Only source syntax has been checked during preparation.

```sh
python3 .product/evaluations/cli-delete-confirmation-v1/run.py SOURCE FULL_REVISION NODE_EXECUTABLE OUTPUT_JSON
```

Each scenario creates an isolated file library and invokes the actual packaged CLI using argument arrays. For real confirmation, Python `pty.openpty` attaches only the child CLI to its owned slave. The parent reads the exact native `Delete /delete-owned? [y/N]` bytes from its master before any second operation. A second actual CLI can then finish a versioned edit, remove/recreate the same command, or change an unrelated record. Only after completion does one `os.write` send the full `yes\n` or `no\n` bytes to that private child. No `/dev/tty`, graphical terminal, physical keyboard/mouse, global input, focus, editor or clipboard interface is involved.

The two stale scenarios require nonzero actionable feedback and exact preservation of full incoming library bytes, file modification timestamp, current record/history, settings and unrelated records. The remove/recreate setup must actually reuse the same command-derived ID while changing the full record. A native confirmation must appear exactly once and receive exactly one answer. A separately launched fresh confirmation after the versioned stale case must successfully remove the intentionally reviewed current record. The stale receipt and saved state are recorded before that explicit action.

Five positive controls cover ordinary affirmative, cancellation, explicit `--yes` in a private TTY, noninteractive invocation with ignored stdin, and an unrelated write while confirmation waits. Ordinary affirmative removes only the target. Cancellation preserves complete library bytes and modification timestamp. Explicit/noninteractive bypasses must emit no confirmation and receive zero answer writes. Their before-state is captured before spawning, because they can finish without blocking on a prompt. Unrelated activity remains deeply exact alongside the intended target removal. Usage-only, alias reassignment and missing-library transitions are independent holdouts.

Every result contains complete before/after file bytes and objects, the pre-answer state, each competing CLI receipt, raw terminal transcript, native prompt count, written answer byte count, final status and remaining files. The file modification time is a decimal string to retain nanosecond precision in JSON consumers. The fixture uses the normal seed records plus two synthetic prompt records. No timestamps are used to establish ordering: emitted terminal bytes, completed process receipts and explicit fd writes provide that evidence.

A repeated prompt or hang receives no second synthetic answer. The owned child is terminated after the bounded wait, its transcript/status are preserved and the timeout check fails. This is a hang bound, not a latency benchmark. If the expected first confirmation is never emitted, the driver preserves completed scenario records and reports an observer/precondition error. No product conclusion can be drawn for an incomplete suffix. Future observer repairs must preserve first output and keep identical criteria across revisions.

The runner records source revision, standalone bundle hash, script/scenario hashes, Python/Node versions and all named predicates. A scenario passes only when every predicate passes. All child processes, private PTY descriptors, owned scratch and libraries close/remove in `finally`. This suite measures synthetic CLI outcomes. Human confirmation interpretation, prevalence, adoption and graphical terminal usability remain unmeasured. Product code, ledger, releases and remote writes are outside the evaluator's scope.

## Baseline

Exact accepted 047 source `4ad875edf9d52a44751921d3720f4a78295685b9`, CLI SHA-256 `bd6a2beaf80cd63f8aa5c9f5d797d6f43a39741e2c839628e48585c957c7139c`, passes **5/7** scenarios and **59/70** assertions on its first run. [Complete record](baseline.json)

Both stale cases emit exactly one native confirmation and receive one answer, but exit0 and remove the newer saved record. Its bytes/mtime/current record cannot remain exact afterward. Same-command recreation really reused the ID while changing the record. The explicit fresh-confirmation criterion also fails in the versioned case because the stale command already removed the intended current record; the observer does not recreate it artificially to claim success.

The five ordinary yes/no, TTY `--yes`, noninteractive and unrelated-update controls pass. Bypass cases have zero prompt/answer counts; cancellation retains full bytes and nanosecond file timestamp. Every competing CLI completed before the owned answer write. All settings and other saved records stay exact. No observer changes or repairs occurred. All private terminal fds, child processes and disposable paths closed or were removed in `finally`.

## First candidate

Exact candidate `34c8fc641a37fd4963a783fb5902bc8cb7b34cd3`, standalone CLI SHA-256 `f1c8cf2e770c421c553b7b4a9ab18f57c09382cf0e0116ba6eaa2e1d5b23366e`, passes **7/7** scenarios and **70/70** assertions on its first run. Frozen runner and scenario hashes are identical to the baseline. [Complete candidate](candidate.json)

The held versioned edit and actual equal-ID remove/recreate each cause a nonzero reviewable conflict after one native prompt and one affirmative answer. Full saved bytes, nanosecond modification timestamp, current record/history, unrelated records and settings remain exact. No repeated prompt or waiting retry occurs. A separately invoked fresh confirmation can then remove the deliberately reviewed current record. Ordinary yes/no, TTY `--yes`, noninteractive invocation and an unrelated concurrent change all retain their measured behavior. All child processes, owned terminal descriptors, scratch directories and synthetic libraries closed or were removed. No observer repairs or fixed criteria changes followed the candidate result, and no user UI, global input, clipboard or real library was involved.
