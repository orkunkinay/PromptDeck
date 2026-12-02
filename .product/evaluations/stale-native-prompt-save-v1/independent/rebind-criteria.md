# Same-text read and Undo origin challenge

Frozen after the first candidate implementation was available and before this challenge's execution. This is a distinct adversarial test, preserving the original five scenarios unchanged.

A native editor starts dirty. The saved origin changes while its serialized visible representation remains identical to the original clean text. Three controlled cases change the active library to a second real file, replace the persisted record identity, or replace the effective default version with the same body. Record/version replacements are explicitly synthetic fixtures, not CLI acknowledgements.

An incidental `workspace.fs.readFile` returns that same visible text from the latest origin while the editor stays dirty. Actual native `undo` then returns the existing document to its original clean text without closing, reopening or requesting a saved-version reload. A new native draft and one Save follow. Matching text and a clean dirty flag must not establish that the user loaded the newly delivered library/record/version identity. The Save must reject that origin change, retain the fresh draft/selection and preserve both relevant saved files byte for byte.

The observer records the incidental payload, dirty document, actual Undo result, fresh draft, workbench Save attempt, provider write count, feedback and exact saved records. Each scenario requires same-visible-text delivery, an actual clean Undo transition, one Save/provider call, no clipboard use, a visible conflict, unchanged saved data and exact fresh draft retention. No test injects provider state, origin metadata or native change events.

```sh
node .product/evaluations/stale-native-prompt-save-v1/independent/rebind-run.mjs SOURCE FULL_REVISION /tmp/native-undo-origin.json
```

All three cases must pass before acceptance. An inability to produce the stated native Undo lifecycle is an observer/setup limit, not a passing product result. A rejection of the first candidate under this challenge must remain recorded even if the original five pass.
