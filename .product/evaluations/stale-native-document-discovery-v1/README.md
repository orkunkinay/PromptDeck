# Stale native prompt document discovery

Exact accepted source `c17ecd85e999c08a69b2cbbea80043ab0e1a38d9`, built archive `/tmp/promptdeck-042-baseline-EWNmRk`, actual installed VS Code 1.147.0 and the packaged CLI. Three sequential synthetic journeys completed on their first attempt. Each host used an isolated extension copy, short temporary profile path and separate local library. [Complete raw evidence](discovery.json) records native document text/dirty state, active document, metadata, exact saved versions, CLI receipts, feedback, process exit and source/artifact hashes.

| Journey | Saved state before native Save | Actual native Save outcome |
| --- | --- | --- |
| Positive control, no external edit | Original v1 contains `BASE-BODY\n`. Native document contains authored title, aliases, tags, description and `NATIVE-DRAFT-BODY\n`. | The document becomes clean and exactly those fields/body replace the default v1. |
| CLI creates a newer version | After the native document is already dirty, actual CLI `edit` exits 0 with its distinct metadata and `CLI-NEW-BODY\n` in default v2. Before native Save, the native draft is still exactly its prior authored text. | Native Save becomes clean, replaces all tested authored metadata and overwrites v2 content with `NATIVE-DRAFT-BODY\n`. No saved version retains `CLI-NEW-BODY\n`. |
| CLI minor edit | Actual CLI `edit --minor` exits 0 with its distinct metadata and `CLI-NEW-BODY\n` in v1. The earlier native draft remains dirty and exact. | Native Save becomes clean, replaces tested metadata and overwrites default v1. No saved version retains `CLI-NEW-BODY\n`. |

The packaged CLI process fully exits before the controller asks the native host to Save. No overlapping transaction or file lock timeout is involved. The native host signals readiness only after actual `TextEditor.edit` has made the prompt document dirty and exact. It then waits for the explicit CLI-complete marker and executes `workbench.action.files.save`. The saved file read immediately before native Save matches the CLI commit. This demonstrates a stale authoring snapshot after a later completed edit, separate from O40's protection against overlapping file transactions.

The native document keeps the same prompt URI throughout. Source inspection shows that the provider reads the latest row during `writeFile`, then applies the older parsed document with `minor: true`. It retains no baseline associated with the earlier read. The actual output confirms that the current default version's content can be replaced by this older document. The provider produced no information, warning or error feedback in any of these three cases. The native Save command's resolution is recorded separately from the document becoming clean and the exact saved payload.

Only temporary generated-bundle feedback and clipboard calls are instrumented. Feedback wrappers forward to the actual native API. Clipboard writes are captured and throw before the OS clipboard; no clipboard call occurred. The file provider, native editor edit/Save and CLI command are the product implementations. There is no injected library write or simulated provider response. Fixture setup uses the actual CLI. All three native hosts exited 0, and every temporary profile/library was removed.

```sh
node .product/evaluations/stale-native-document-discovery-v1/run.mjs SOURCE FULL_REVISION OUTPUT_JSON [VSCODE_EXECUTABLE]
```

The runner requires a built native extension and packaged CLI in the selected tracked source archive. The short `/tmp/pd043-...` profile keeps native IPC paths within platform limits. Failed readiness or completion is preserved as an incomplete diagnostic. No original observation was repaired or rerun.

These are synthetic observations for one same-record authoring workflow. They provide no user-frequency, adoption, latency, screen-reader or platform-wide claim. A future experiment should capture the read authoring baseline and compare it inside the existing file transaction, reject a stale Save without clearing the native draft, and require a new explicit recovery decision. Usage-only changes, unmodified/native repeated Save, metadata-only changes, and read/reload behavior are open holdouts. No product change or acceptance decision follows from this discovery.
