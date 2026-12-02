# Independent ledger evidence verification

Frozen before candidate inspection. The driver copies the selected exact ledger script into disposable Git repositories with synthetic states and histories. It never reads or mutates the real state file. Fixture commits use the repository owner's configured identity and are never pushed.

The unusual valid evidence path contains spaces, a colon, a tab, Unicode and a newline. Its binary payload contains NUL, CRLF, invalid UTF-8 and header-like text. Exact verification must accept the committed bytes. A repeated reference with two valid digests passes, while a wrong second digest must reject even if object bytes are cached. Another reference points to an older real commit while HEAD and the working copy each contain different bytes. The old digest must pass and a working-copy substitute must fail.

Three child-failure cases prepend only an owned Git shim to PATH. Its nonzero mode returns the actual valid object bytes, or default batch framing for the observed invocation, then exits7. Truncation removes the final output byte with status0; the trailing mode appends unrequested bytes. On the original per-object reader those last two modes change raw blob bytes and must fail the checksum. On a batch reader they test incomplete terminators and excess framing. The original contracts and genuine protocol differences are preserved. The shim records its actual argv, framing choice, output digest and exit mode. It delegates every non-cat-file Git command to the real executable.

Every rejected check must return a clear nonzero receipt, leave exact ledger bytes and Git HEAD/status unchanged, and release no persistent lock. Timeouts are observer failures rather than acceptable rejection. A healthy isolated open/start/advance sequence must record its committed revision/digest. An advance against uncommitted evidence must reject without changing that private ledger. A separate SHA-256 Git repository covers the script's existing supported64-character revision syntax when installed Git supports that fixture.

```sh
python3 .product/evaluations/ledger-batch-verification-v1/independent/run.py SOURCE FULL_REVISION NODE_EXECUTABLE /tmp/independent-ledger.json
```

The approved original script is pinned in scenarios.json. Run one correctness pass per selected script. Wall-clock sweeps and process-memory measurements belong to the separate fixed owner. No product source, real ledger, UI, global input, clipboard or external service is changed. All owned processes, repositories and temporary files are removed.
