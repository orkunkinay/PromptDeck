# macOS CLI clipboard capability discovery v1

Synthetic actual packaged CLI evidence on candidate`820590177e1c0f24bc8a5c9c9416d7a4eabb2322`, exact bundle SHA256`26f8a65a98b2a11be00ca259a15a2ae521af2565a6f7bae4f6038984c7d2dd46`, `/tmp/promptdeck-051-candidate-1rODRF`. Two isolated PATH environments, no OS clipboard, desktop/UI/input/focus, real prompt data or network involved. This is a narrow capability claim, not real-world frequency or other-platform evidence.

```sh
node .product/evaluations/cli-clipboard-capability-discovery-v1/run.mjs SOURCE REVISION OUTPUT.json
```

Each case creates a synthetic prompt via actual packaged `add`, then actual `doctor --json`, then actual `copy`. All invocations use absolute trusted Node, explicit owned library, owned HOME/TMPDIR and PATH consisting exclusively of an owned directory. Empty case contains no executable. Positive case contains only a private `pbcopy` recorder with an absolute trusted Node shebang; it captures stdin into an owned file and never invokes another tool. Bounded synchronous children settle before owned root removal in `finally`.

## Observations

- Empty PATH: doctor exits0 and reports `clipboardAvailable:true`. Actual copy exits3 with `spawnSync pbcopy ENOENT`, no success receipt, no saved usage increment (usage0→0). No command can resolve through this PATH.
- File-only recorder PATH: doctor exits0 and reports true but makes **zero recorder calls** and preserves exact library bytes. Copy exits0 with usual success receipt. Recorder runs exactly once, with no arguments, and receives the exact47 UTF-8 bytes including α and internal newline, no added final newline. Saved usageCount0→1 and absent useCount→1. Copy's success receipt names clipboard, but the controlled boundary here is exclusively a file recorder, not the real clipboard.
- Doctor preserves full library bytes in both cases. Its prediction does not distinguish absent command from a resolvable command on this macOS host. Source`src/core/clipboard.ts` returns pbcopy from platform alone and `clipboardAvailable` tests only non-null. Failure handling itself is truthful and leaves usage safe.

Potential opportunity: make capability prediction account for executable availability without invoking a clipboard write. This discovery does not claim executable presence guarantees successful clipboard service access, permission or environment validity. No change implemented or benchmark acceptance decided. Full first raw receipts and exact bytes retained compressed alongside compact hashes. No retries or observer changes.
