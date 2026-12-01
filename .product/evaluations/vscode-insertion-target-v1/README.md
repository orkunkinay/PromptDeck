# VS Code insertion target v1

This suite runs PromptDeck's tracked commands in an actual isolated VS Code extension host with synthetic documents and a temporary prompt library. Build the selected extension through its normal entry point first.

```sh
npm run build --prefix extensions/vscode
node .product/evaluations/vscode-insertion-target-v1/run.mjs "$PWD" /tmp/vscode-target-result.json
```

The optional third argument is the VS Code CLI path. The launcher defaults to the installed macOS application. Set `PROMPTDECK_EVAL_COMMIT` when evaluating an archived source tree. The result records source, original bundle and scenario hashes.

The runner copies only the built extension package into a temporary directory. The VS Code clipboard API is immutable, so the runner replaces each native clipboard call in that temporary generated bundle with a file recorder. Notification calls are recorded and forwarded to VS Code. Prompt selection and placeholder entry still use native Quick Pick and input boxes, accepted through VS Code's commands. The launcher removes the temporary extension, user profile and library after the test. The repository source and system clipboard are untouched.

The nine fixed cases cover insertion at a cursor, selected text and multiple cursors, Search Insert, changing the active document during placeholder entry, closing the original editor, starting without an editor and cancellation. The saved placeholder default is VALUE so input is deterministic. A successful launcher exit reports completed infrastructure. Inspect each case's pass value to decide the experiment.

The baseline at `df671fd` passes 6/9. Both ordinary and Search Insert write into document B when the command began in document A and the active document changes during placeholder entry. Usage increments once. Closing A triggers the existing clipboard fallback. Positive controls and explicit no-editor fallback pass.

These are synthetic actual-host outcomes. They do not measure human discoverability or task time, third-party editor integration, real clipboard paste, or remote workspace behavior. The source-level question about handling a false `editor.edit` result remains separate.

Candidate `0385148` passed all nine fixed cases with the same scenario hash. Its shared insertion path checks the captured editor before writing. Both target-drift cases and the closed-target case now produce retry feedback with zero copies and usage changes. The first archive run omitted `PROMPTDECK_EVAL_COMMIT` and failed while recording provenance after the host completed. The completed candidate artifact comes from a rerun with the exact revision supplied.

Use `independent/run.mjs` with the same arguments to check separate-pane
identity, a return to the original pane while the input is still open, and
initially having no editor. The first observation is retained with its
original probe. That probe actually recreated an editor view in the
same pane and failed to activate an intended split pane, so it did not
establish the intended transitions. The final probe records the identity
and pane at each transition. [Independent checks](independent/final.json)
