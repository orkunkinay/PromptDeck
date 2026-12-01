# VS Code insertion outcome v1

This suite runs actual PromptDeck commands in an isolated VS Code extension host. Build the selected source's extension first, then run the same scenarios against baseline and candidate.

```sh
npm run build --prefix extensions/vscode
node .product/evaluations/vscode-insertion-outcome-v1/run.mjs "$PWD" /tmp/native-outcome.json
```

The optional third argument is the VS Code CLI path. The default is the installed macOS application. For source archives, set `PROMPTDECK_EVAL_COMMIT` to the evaluated revision. The launcher records source, bundle and fixed-scenario hashes. Each run uses a temporary profile, extension and synthetic file library.

Only the temporary generated bundle is instrumented. Native clipboard calls write to a file recorder, protecting the system clipboard. PromptDeck notification calls are recorded and forwarded to VS Code. A native edit wrapper records the requested builder operations and the actual edit promise's boolean, text and version at resolution. It forwards the same insert/replace operations to the real native builder. The probe records state again at command resolution and after 500 ms, and separately listens for document changes. Native Quick Pick and input boxes use the existing command driver. The launcher removes temporary data after the host exits.

The eleven fixed cases cover two read-only provider types through both Insert Prompt and Search Insert, ordinary untitled and writable-provider insertion, selected replacement, identical-text replacement, multiple cursors, LF content in a CRLF document and cancellation. Each read-only fixture has a unique URI so a closed prior editor cannot affect a repeated case. The direct concurrent edit control at the end observes the native API outside the product acceptance count.

The baseline at `1c46d27` passes 7/11. Each of the four read-only cases sends the intended insertion to the native builder. The native call resolves true, while document text and version stay unchanged both at promise resolution and after settling. PromptDeck records one use and gives no failure feedback. The writable controls change as intended. Exact-text replacement is a successful no-op in text, with one use. It also increments the native document version on this installation.

These are synthetic outcomes from actual VS Code 1.147. They do not establish prevalence, human discoverability, remote-workspace behavior or native clipboard paste. The recorded native return value and reflected document state must be interpreted together.

Candidate `7d85dfa` passed 11/11 with the same scenario hash. The four read-only targets retained their original text, version and zero usage, with failure feedback naming an editable document or Copy Prompt. The native reply stayed true in these cases. The result check handled that observed no-effect state without a timer. Seven successful controls retained their expected document and usage behavior. Independent native boundary review passed 5/5, the separate injected false-return check passed 1/1, and the prior 020 target suite retained 9/9. Their raw classifications are preserved in independent.json and target-regression.json.

Run the independent native probe using `independent/run.mjs` with the same
source and output arguments. `independent/run-false.mjs` runs the separately
labelled injected false-return boundary. The raw result includes the actual
probe hash for these holdouts. [Independent evidence](independent.json)
