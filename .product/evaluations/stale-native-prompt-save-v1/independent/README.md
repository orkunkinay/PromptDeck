# Independent native Save authoring ownership

Prepared before baseline or candidate inspection. Five targeted native hosts use a distinct `/independent-save` origin and dirty text with a reversed selection. Each host opens the real virtual document, edits through the native editor and invokes the workbench Save command. Exact saved files, dirty text, selection, feedback and provider write calls are recorded separately.

- An actual packaged CLI minor edit changes `BASE-BODY` to equal-length `NEXT-BODY`. The observer explicitly restores the old prompt/library timestamp and file mtime as a controlled fixture. While the editor stays dirty, `workspace.fs.readFile` reads the virtual file. That read must return current saved text without authorizing the editor's older draft. Its Save must leave the exact saved bytes and draft/selection intact.
- An actual CLI removal must survive the stale document's Save attempt. The old editor cannot silently recreate its origin.
- A controlled raw row replacement keeps the command and authored representation but changes the persisted prompt ID and version promptId. The stale Save must preserve the replacement row exactly. This direct fixture construction is labeled separately from CLI acknowledgements.
- An actual temporary VS Code configuration change points `promptdeck.libraryPath` at another real synthetic file with the same command. Both the original and new library must remain exact across the old document's Save attempt.
- A core usage-only update runs against the file after the editor loads. The dirty document then Saves twice with two different bodies. Both Saves must become clean, advance the accepted base, retain the existing default version and preserve the latest usage counters.

Each conflict has one explicit workbench Save and one observed provider write invocation, zero saved mutations, visible conflict feedback and the exact original dirty text/selection. The positive has two workbench Saves/provider calls and the expected minor-save results. Automatic retry is not part of this protocol. The usage helper bundles the selected archive's real synchronous `PromptLibrary.recordUsage` API and invokes no clipboard operation.

The generated native bundle is instrumented only at feedback, clipboard and filesystem-provider write-entry boundaries. Clipboard calls are recorded and blocked. The host uses temporary native settings and profiles; configuration changes affect only that temporary profile. Short numeric profile paths avoid the previously observed macOS IPC limit. No baseline launches before the accepted comparator is confirmed.

```sh
node .product/evaluations/stale-native-prompt-save-v1/independent/run.mjs SOURCE FULL_REVISION /tmp/independent-stale-save.json
```

All five scenarios and constituent checks must pass. Original 020/022 target/readonly controls and 040 mixed file ownership remain separate regression gates. No human recovery rate, performance or cross-platform claim follows from these controlled data and native actions.
