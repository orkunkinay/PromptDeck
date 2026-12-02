# Empty direct CLI edit discovery

At exact accepted source `a0da74e41222fca6eca9eb7d349731a0471251d0`, the actual packaged CLI acknowledged an update for an existing prompt even when `edit /empty-edit` supplied no authoring flags or content source. Stdin was closed. The saved library bytes changed at exactly two recursive JSON locations, library updatedAt and that prompt's updatedAt. The prompt's authored data, history, default version and every other field stayed exact. [Receipts, fields and artifact hashes](discovery.json).

Three narrow probes were run against distinct synthetic libraries.

| Probe | Actual acknowledgement | Saved difference |
| --- | --- | --- |
| `edit /empty-edit` | status0, `Updated /empty-edit (empty-edit).` | Only library and prompt timestamps |
| Title-only edit | status0, same update acknowledgement | Requested title and timestamps; original v1 history retained |
| Explicit content edit | status0, same update acknowledgement | Requested body and a new v2, with prior version retained |

The empty edit supplied no actual change and created no version, yet its message and timestamps resembled an authoring update. That is the verified observation. Whether people deliberately rely on this timestamp-only action remains unverified. No downstream merge decision, ranking effect, lost content, user dissatisfaction or frequency was measured. The controls establish that ordinary requested edits work through the same entry point.

The source mechanism is visible in the matching archive. Direct cmdEdit constructs an update with undefined authored fields when none were supplied. updatePrompt still assigns a new prompt updatedAt and writes the library, whose updatedAt also advances. A future hypothesis could test early edit guidance for an invocation that supplies no change. It needs a separate declared decision about intentional timestamp-only behavior and compatible explicit-empty content handling.

```sh
node .product/evaluations/cli-empty-edit-discovery-v1/run.mjs SOURCE FULL_REVISION /tmp/empty-edit-discovery.json
```

The exact raw output is preserved in discovery.raw.json.gz with encoded/decoded hashes. executed-observer.mjs.gz preserves the actual source corresponding to its original runner hash. The portable runner removes one unused path declaration after the run, with no changed operation or boundary. No repeat run was made merely for that cleanup.

All three commands used closed stdin, synthetic owned files and an explicit false editor safeguard. No `--edit` operation or actual editor was requested. No desktop, global input, browser, clipboard or user data was involved. All child commands ended, no observer error occurred and the temporary tree was removed.
