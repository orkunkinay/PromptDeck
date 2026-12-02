# Native entered placeholder values v1

Fixed suite prepared before the O44 product trial. The [original discovery](../vscode-placeholder-values-discovery-v1/) remains unchanged. This version extends its exact actual QuickPick → InputBox → Insert path with repeated placeholders, default values, supplied override of a stored fallback, explicit caret and usage assertions, saved authoring equality and zero clipboard writes. Native Search and Copy actions use separate independent fixtures and acceptance evidence.

Nine deterministic cases cover ordinary, `constructor`, `__proto__`, mixed three-name input, repeated `__proto__` with one actual input, cancellation, an ordinary prefilled default accepted without typing, an entered `__proto__` override of its stored default, and an explicitly optional empty value. Exact expected text is declared in fixture/scenarios before baseline. The optional empty case is a positive compatibility control. Required empty input policy is outside this experiment.

Every interaction verifies the isolated native workbench title and URL. The actual selected canonical row, visible InputBox prompt/name, initial input, entered input read back and resulting editor text/caret are recorded. Each successful Insert requires one use for its selected prompt and exact saved authoring fields for every record. Cancellation requires the complete file library and document to remain equal. Repeated-template setup lists one distinct input and requires both positions to receive the same value. Unexpected additional input prevents command settlement and is a failure.

The generated temporary extension has the same file-only clipboard guard as discovery, now asserted zero for every Insert case. OS clipboard calls are not used. The runner removes only its owned profile/process. Short loopback profiles and a fixed deadline preserve the existing isolation safeguards.

```sh
node .product/evaluations/vscode-placeholder-values-v1/run.mjs SOURCE FULL_REVISION /tmp/native-values.json
node .product/evaluations/vscode-placeholder-values-v1/cli.mjs SOURCE FULL_REVISION /tmp/cli-values.json
```

The source archive must already contain the built native extension and packaged CLI. All scripts are syntax checked. Baseline awaits the accepted O43 comparator and exclusive native slot. There is no product change or acceptance decision here. Native bytes, selection, usage and error results are synthetic evidence; human completion time, satisfaction and prevalence remain unmeasured.
