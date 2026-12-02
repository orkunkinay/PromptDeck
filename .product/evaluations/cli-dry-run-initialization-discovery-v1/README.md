# First-use CLI import preview writes a library

Actual packaged CLI at accepted `ee101f6689e606880dc56b4ca360210324e99e23` prints “no changes written” for a successful first-use `import --dry-run` while creating the selected missing library and its parent directories. The resulting library contains five example prompts, without the new prompt from the incoming backup. The permanent file-writer namespace also appears. [Exact receipts and filesystem observations](discovery.json)

Three bounded synthetic probes used a valid backup created through ordinary CLI add/export. The backup contains five default seeds and one new known prompt. Each probe explicitly selects its temporary library with `--library`.

| Probe | CLI result | Filesystem and data result |
| --- | --- | --- |
| Missing nested parent/library, `import good-backup.json --mode merge-safe --dry-run` | Status 0, no stderr, text says no changes written. Preview reports six incoming, one new and five unchanged. | Previously absent parent and library appear, along with `.library.json.promptdeck-writers`. The 11,674-byte library contains five seeds and no imported fixture. |
| Existing library, same import with `--dry-run --json` | Status 0, valid JSON, zero new and six unchanged. | Full existing file bytes and directory tree stay exact. No ownership namespace is created by this read. |
| Deliberate actual merge-safe import into another missing nested target | Status 0, acknowledgement reports one added and zero merged/replaced/skipped. | Six prompts exist afterward. Exact print of the new prompt returns the intended Unicode body plus LF. |

The first-use counts are internally consistent with the seed state and the deliberate actual import. The new prompt is not secretly imported by the preview. The discrepancy is creation of persistent default state while presenting the action as observational. Existing-library preview already behaves observationally. No malformed input, permission injection or concurrency hold is involved.

Source explains the distinction. `PromptLibrary.planImport` validates the backup, then calls `store.load`. The latter intentionally initializes a missing file through its write-ownership transaction. The CLI's dry-run branch prints its no-change message after that call. Actual import independently plans against its transaction's saved state and remains the authorized write control. Other first-read commands may also initialize, but they were not tested in this discovery and do not inherit this command's explicit dry-run promise.

```sh
node .product/evaluations/cli-dry-run-initialization-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/dry-run-discovery.json
```

`SOURCE` needs its normal built `bin/promptdeck.mjs`. The runner uses Node built-ins, real subprocesses and explicitly selected disposable assets. It records before/after existence, directory listings, file sizes/hashes, actual stored prompt rows, stdout/stderr/status, source/package/observer identities and the positive reuse result. The full raw is `discovery.raw.json.gz`; its encoded and decoded SHA-256 are in the summary. First run completed without observer repair or retry. Every child and temporary library, namespace and backup closed/was removed. No UI, browser, keyboard, mouse, focus, clipboard, product source, ledger or push was used.

This supports a bounded preview-side-effect experiment. The comparison should preserve existing-library counts and intentional first-use seed semantics during actual import, while keeping a dry-run target and parent absent. Population frequency, user surprise, general read-command initialization and read-only filesystem behavior remain unmeasured. This is a discovery, not acceptance of a remedy.
