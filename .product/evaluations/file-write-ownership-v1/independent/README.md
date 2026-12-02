# Independent mixed file-library ownership holdouts

Preparation frozen before baseline or candidate inspection. Two actual packaged CLI/native VS Code cases use a shared synthetic file library. The native extension activates its real `promptdeck:` filesystem provider, opens an existing B prompt document, edits its serialized body through `TextEditor.edit`, and invokes `workbench.action.files.save`. This exercises the supported Save entry point and the actual synchronous provider mutation path.

The coordinator starts an actual packaged CLI add A, waits for its native rename barrier, and pauses that owning process with SIGSTOP. The native Save must report known busy before changing library bytes, retain exact dirty draft text, and avoid a false success. The hold publishes the candidate's real ownership claim if any; it neither fabricates nor edits claim metadata. A paused live process never becomes dead based on elapsed time.

In the first case, resume A and permit its one pending rename. A must acknowledge success and retain exact body/v1 payload. Only the previously observed busy receipt authorizes the coordinator's explicit one-time native retry. That retry must save B's exact body/default version while preserving A. In the second case, kill the held CLI before rename. Its operation has no success acknowledgement. The explicit native retry must safely recover its actual dead claim and save B while A remains absent. Concurrent dead cleaners and malformed-claim cases are covered by the separate fixed writer suite, so this holdout tests recovery through the distinct provider path.

A baseline that acknowledges B then loses it after A commits is a failure and receives no retry. Automatic retry would conceal acknowledged loss. First Save feedback, command resolution, dirty state, exact text, snapshots, CLI exit/acknowledgement and final records are all preserved. Native feedback is observed and forwarded. Clipboard writes are redirected to a temporary recorder; this journey calls no clipboard action.

The two scenario predicates were frozen before launch. Source and bundle hashes, barrier payloads and scripts are recorded with every result. Timeout bounds only detect stuck observers and establish no responsiveness claim. Each native host uses temporary user-data/extensions profiles and only directly spawned synthetic processes may be paused or killed. No user app, file library or OS clipboard is accessed.

```sh
node .product/evaluations/file-write-ownership-v1/independent/run.mjs SOURCE FULL_REVISION /tmp/mixed-owner.json
```

Acceptance requires both known-busy/explicit-retry paths and every constituent predicate. Native Save must preserve its exact draft on contention and acknowledge a clean document only after the provider mutation succeeds. Population frequency, same-record stale editor conflicts, external writers and other filesystems remain outside this synthetic test.

The actual accepted baseline at `ede7a6d22abbb1220a38dbb24f7adfe35254ce25` completed both scenarios and passed 0/2. In the paused-live case, native B Save returned with a clean editor and exact B edit stored. Resuming CLI A acknowledged its add and restored B's old body from its earlier pending snapshot. The native editor stayed clean with the newer text. This is a mixed-interface acknowledged loss, beyond the original two-CLI discovery. In the killed-owner case, native B Save succeeds on the old build before A dies, so it does not exercise the proposed busy/recovery contract. Its exact data/control results remain in raw evidence rather than being labeled a second loss.

Two initial attempts never reached native actions. The first observer omitted early exit logs, then the diagnostic revision recorded VS Code's explicit IPC path-length failure. Shortening only the test's temporary root and scenario path allowed both existing native/data predicates to run. `baseline-initial-observer.json`, `baseline-ipc-path-observer.json` and `run-initial.mjs` preserve this history. No product expectation changed. Both initial temporary profiles were removed, and their directly spawned processes exited.
