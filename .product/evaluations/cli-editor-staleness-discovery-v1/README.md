# Stale external-editor document discovery

On exact accepted source `9bc0312e0128566a2319d87b78941deec9817587`, the actual packaged CLI reports success after a stale external-editor document overwrites an independently completed edit. The competing body is also absent from saved history afterward. [Complete synthetic record](discovery.json)

The runner builds/uses the tracked standalone CLI in an exact archive. It explicitly assigns the child process's `EDITOR` to the included controlled Node script and gives the CLI ignored stdin. The script receives the CLI's real temporary frontmatter document, records it, and waits on a disposable marker. A second actual packaged CLI then finishes `edit --content ... --title ... --alias ...`. Only after that process exits does the harness release the script, which writes its stale document and exits. No UI, keyboard, mouse, window focus, real editor, clipboard, user library or external service is involved.

| Case | Observed result |
| --- | --- |
| Normal `edit --edit` | Exit0 and Updated. The local body/title save in place to v1. The CLI removes its temporary file/directory after completion. |
| Stale document after competing edit | Competing CLI exits0 first and saves its body/title/alias in new v2. Stale external-editor completion then exits0 and reports Updated. Current v2 is rewritten to the local stale body; the competing title and alias reset to the old document values. v1 remains the original body, and no saved version contains the competing body. |
| External-editor cancellation after competing edit | Controlled editor exits1 without saving. CLI exits1 with its existing editor-exit message. The competing library stays byte-for-byte identical, including v2, title and alias. |

Every case records the full library before opening, after the competing process and after release; actual CLI output/status; original/edited frontmatter text; IDs, versions and final `print --exact` output. No timestamps are used as the ordering oracle. The editor-open marker proves the original document is already held, the second child receipt proves its completed edit, and a single explicit release allows the first child to continue. The controlled ordering isolates an external document's lifetime across two individually serialized library writes. The 040 write ownership mechanism serializes individual writes. It does not reserve authoring content while a human/editor process is open.

Source inspection locates the lifecycle in [the tracked CLI runner](../../../src/cli/run.ts). In exact `9bc0312`, `cmdEdit` serializes the resolved saved prompt before awaiting `readEditedDocument`, then calls `library.updatePrompt` after the external editor returns. The default `editInEditor` adapter writes that input before spawning its configured editor, reads the returned text, and unconditionally removes the scratch directory in its `finally` block. There is one awaited editor call and one update call in this path, with no automatic authoring retry loop. This is a source fact, separate from the native receipts.

The actual temporary draft path and containing directory are absent after each CLI exits. Thus the original temporary file cannot be reopened for recovery. The harness copied its text into the diagnostic result before exit as evidence; the product did not expose a surviving recovery path. `print --exact` confirms that final default content is the stale body in the overwrite case. The cancellation control's original saved bytes remain exact. The raw stderr also preserves the runtime's existing child-process shell deprecation warning.

```sh
node .product/evaluations/cli-editor-staleness-discovery-v1/run.mjs SOURCE FULL_REVISION OUTPUT_JSON
```

The source archive used here is `/tmp/promptdeck-046-discovery-source-ePFKG9`, built using its tracked `npm run build:cli`. Output records source revision, standalone bundle hash, harness/editor hashes and Node version. A native OS process invokes the explicitly assigned non-GUI script. This supplies neither a graphical editor evaluation nor a claim about default user editor behavior. Only synthetic local data was used. Three cases completed on the first run without observer repair. All subprocesses exited and the disposable libraries/control markers were removed in `finally`.

The observed opportunity is an expected-authoring snapshot check when the edited document returns, coupled with recovery of the unsaved document if a conflict rejects. Future controlled criteria should distinguish same-prompt content/metadata changes from unrelated library activity and usage-only updates, retain cancellation/no-change behavior, and cover minor/default in-place versus explicit new-version saving. Neither a new product behavior nor an acceptance threshold is registered by this discovery.
