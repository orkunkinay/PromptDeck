# CLI confirmation ownership discovery

The actual CLI removes a record changed or recreated by another completed CLI while the first process is waiting for confirmation. It exits0 and reports Removed. Exact accepted source `460f44e209971a8c54a8681366569df8e85ebd35`, archive `/tmp/promptdeck-047-baseline-nuuZ93`. [Complete synthetic record](discovery.json)

The harness creates a private pseudoterminal with Python `pty.openpty` and attaches only the synthetic child CLI's stdin/stdout/stderr to its slave. It captures the native `Delete /confirm-owned? [y/N]` output before starting the competing mutation. The second actual packaged CLI finishes its edit or remove/recreate operation before the harness writes the literal `yes\n` bytes to the owned terminal's master file descriptor. It does not open `/dev/tty`, send global key events, move focus or contact an application window. Other children have ignored stdin and ordinary output pipes.

| Case | Actual result |
| --- | --- |
| Ordinary `yes` | Native confirmation appears, the intended target is removed, exit0. Other records and settings stay exact. |
| Ordinary `no` | Native confirmation appears, cancellation exits0. The full library bytes remain identical. |
| Edit while confirmation waits | A second CLI saves a newer body/title/alias and v2. After it exits0, `yes` removes that complete newer record and history. The first CLI exits0 and reports Removed. |
| Remove/recreate while confirmation waits | A second CLI removes the original record and adds the same command with replacement title/body and a new initial history. After both receipts succeed, `yes` removes the replacement. The first CLI exits0. |

The replacement reuses the command-derived record ID. The original and replacement IDs are therefore equal despite different creation time, content, title and histories. The raw result preserves both complete objects. A future guard comparing IDs alone would not distinguish this case. No user intent or misunderstanding is inferred from the result; the measured fact is the mutation performed after the original confirmation prompt.

The runner records complete library bytes/objects before the first process, after the competing process and after the reply; terminal transcript and answer byte count; child statuses; current/original target IDs and fields; settings; unrelated records and remaining files. All cases leave only `library.json` as a saved file in their isolated fixture directory. There is no retained copy of the removed target in the library. The synthetic diagnostics retain the tested objects as evidence, without claiming product recovery support.

Source inspection explains the boundary in [the tracked CLI runner](../../../src/cli/run.ts) and [file library](../../../src/core/library.ts). `cmdRemove` resolves the record before awaiting TTY confirmation, then calls `removePrompt(token)`. The latter independently resolves the token again inside its write transaction and removes the latest record. Individual write serialization does not bind that later resolution to the state associated with the emitted confirmation. The discovery supplies a candidate for a separate expected-snapshot experiment; it does not register a product change or require confirmation for existing noninteractive `--yes` flows.

```sh
python3 .product/evaluations/cli-remove-confirmation-discovery-v1/run.py SOURCE FULL_REVISION NODE_EXECUTABLE OUTPUT_JSON
```

Four cases completed on the first run without observer repair. No clipboard, user library, default shell/editor, graphical interface, keyboard/mouse device or global focus was used. The Python driver uses argument arrays and only owned filesystem paths. It records Python/Node versions, runner and standalone bundle hashes. The normal/cancel controls establish that the native TTY gate actually ran. Every child process exited; private terminal descriptors closed; all disposable libraries and scratch directories were removed in `finally`. Findings are synthetic process outcomes, with usage frequency and human approval interpretation unmeasured.
