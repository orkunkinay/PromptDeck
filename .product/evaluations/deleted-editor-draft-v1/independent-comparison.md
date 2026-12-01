# Independent deleted-draft verification

| Exact source | Holdouts | Finding |
| --- | --- | --- |
| `6b4f28fb4342a19b64f8bd3dba5e3ebf5cc79c6d` | 14/15 | Reverting all six fields retained the deleted draft and blocked Save, but falsely displayed Saved. |
| `da4fd043d63e500b324885ea39b074a67d937b99` | 15/15 | The same retained draft continues to show Unsaved changes. All other controls pass. |

[First observations](independent-first.json) and [final observations](independent-final.json)
preserve the complete original result arrays, including the first failure.
Full revisions, relevant source SHA-256 hashes and audited production artifact
hashes replace temporary checkout paths. Provenance was added from the still
available frozen archives. Original runs did not capture Node/browser version
strings. The original probe hash and the portable driver's hash are recorded
separately because the latter adds provenance and removes unused helpers.

## Coverage and limits

The 15 actual isolated-browser holdouts cover a queued guarded Save released after
another manager confirms Delete; all six retained fields; raw IndexedDB and a real
JSON backup without the deleted ID; hidden saved-version and Markdown surfaces;
sidebar and New prompt Cancel with selection retained; explicit continuation;
a late sibling edit followed by keyboard discard without writes; intentional own
clean/dirty Delete; sole-record and newly-created-record deletion; and a latched
deleted state after manually reverting every field. Desktop 1280×720 and narrow
375×667 controls check the complete notice and recovery action inside the viewport,
the focused Changelog field unobscured, focus identity and all six values.
The final narrow screenshot was inspected separately; screenshots are diagnostic
artifacts stored by the coordinating evaluation, not part of these JSON claims.

This supports the bounded in-tab retention behavior. It does not establish
recovery after reload, browser closure or crash; a complete Save as new workflow;
real-user satisfaction; screen-reader behavior; or performance. The controlled
runtime delay is synthetic. Peer Delete, leave confirmations, keyboard recovery,
backup export and ordinary form actions use actual browser interfaces. No system
clipboard API or personal library is used. Existing 024/025 suites remain separate
regression requirements rather than being replaced by these holdouts.

## Reproduce

From the repository root with existing dependencies, build/package an isolated
tracked source at either revision. Pass its absolute production `dist` directory
and an output JSON filename:

```sh
PROMPTDECK_EVAL_COMMIT=6b4f28fb4342a19b64f8bd3dba5e3ebf5cc79c6d node .product/evaluations/deleted-editor-draft-v1/independent-run.mjs /path/to/first/dist /tmp/orphan-first.json
PROMPTDECK_EVAL_COMMIT=da4fd043d63e500b324885ea39b074a67d937b99 node .product/evaluations/deleted-editor-draft-v1/independent-run.mjs /path/to/final/dist /tmp/orphan-final.json
```

The driver creates disposable browser profiles, synthetic libraries and downloads;
profiles are removed in `finally`. Viewport screenshots are emitted next to the
output JSON. Read `passed`, `total` and each observation: the expected first
candidate failure is recorded without making the driver process fail.

The portable final replay passed 15/15 after formatting/provenance changes. Its
scenario names and assertions are unchanged from the original review. Runtime
seed metadata such as timestamps can differ between fresh profiles, so full
observed records are retained rather than replaced with a normalized summary.
