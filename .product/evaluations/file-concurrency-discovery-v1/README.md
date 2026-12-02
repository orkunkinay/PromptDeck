# Concurrent file-library add discovery

Two actual packaged CLI processes can each acknowledge a distinct new prompt while the final library retains only one. This observation used a disposable synthetic library and the exact CLI built from source `8b99e12b4a21193b213e66225acf4b1634be5ae0`. The tracked CLI runner, library and file-store source bytes match the accepted `ff74760` revision. [Complete result](discovery.json)

Each command loaded the same initial library and built its own complete replacement payload. A Node preload held each process immediately before its real `fs.renameSync`, recording the exact already-written temporary file. The library bytes stayed identical to the initial file while both commands were held. Releasing alpha once produced exit 0 and `Added /parallel-alpha`; the durable library then contained alpha. Releasing beta once also produced exit 0 and `Added /parallel-beta`. The final bytes exactly matched beta's captured pending payload, which contained beta and omitted alpha. The original five seed prompts stayed exact in both pending payloads.

| Observation | Result |
| --- | --- |
| Sequential alpha then beta, ordinary commands | Both exit 0 and both exact bodies remain |
| Concurrent held alpha then beta | Both exit 0, alpha disappears after beta commits |
| Alpha after its own successful acknowledgement | Present |
| Final beta default body and v1 | Exact `BETA exact body` plus LF |
| Existing-library list before and after the trial | File bytes unchanged |
| Both commands held before rename | Initial file bytes unchanged |
| Final file versus beta's pending payload | Byte-for-byte identical |

The source explains the boundary. `PromptLibrary.addPrompt` loads the complete file, checks ownership, appends locally and calls `FileStore.write`. The file store writes a private temporary file and atomically renames it over the destination. That protects readers from a partial file. The transaction spans an earlier read that is independent in each process. Other file-library mutations use this same store, so further native VS Code and mixed-operation experiments are justified. They have not been run in this discovery. The existing product intelligence already identified concurrent file editing as an open question.

The preload forwards the real rename once after explicit release. It alters ordering and records synthetic prompt payloads. The parent drives real bundled `add` commands with explicit `--library` paths, captures their process exits and stdout/stderr, reads durable JSON after each acknowledgement, and closes/removes the temporary resources. No user library, clipboard or product source is involved. Exact source/bundle/preload/runner SHA-256 values and every payload are in the result. First run completed without observer repair or retry.

```sh
node .product/evaluations/file-concurrency-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/file-concurrency.json
```

`SOURCE` needs its normal built `bin/promptdeck.mjs`. The runner uses Node built-ins. The preload is supplied with `--require`, intercepts only the synthetic destination, waits at most 15 seconds and calls the original rename. Its hold is a deterministic interleaving, not a model of measured user timing or population frequency. Only one forced order and distinct-add operation were tested. Normal concurrent success frequency, live VS Code writes, filesystem variants, crash recovery, locks and a remedy remain unmeasured. No product experiment or acceptance is implied.
