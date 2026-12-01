# Backup placeholder metadata v1

Frozen synthetic baseline, not real-user evidence. Source `8ffc38ac814228e42c731bd0d099e04b4513dc74` is the fixed 017 ownership candidate; the already packaged CLI was used without rebuilding. No personal library or clipboard is accessed.

Reproduce with `node .product/evaluations/backup-placeholder-metadata-v1/run.mjs /path/to/bin/promptdeck.mjs <revision> > /tmp/placeholder-result.json`.

The deterministic fixture is embedded in run.mjs. Thirteen scenarios run both merge modes in fresh disposable libraries. Raw records include preview, nonmutation, apply, persisted show and actual strict print. `select-option-order` starts with a select control; `required-no-default` starts without a fallback. The other cases start with an explicit required text field, local default and remembered value.

Baseline: all 26 seeds/applies succeed and all 26 dry runs preserve library bytes. Default-only merge-update is classified unchanged and still prints `Hello local`. Required-no-default merge-update is unchanged and still fails strict execution. Control kind/options changes are also ignored. Recent values, object key order and implicit text controls are unchanged as intended. Missing imported definitions are normalized, but their effective loss of a default is currently ignored. Both modes append compatible history with new placeholders and strict execution then reports missing `place`; ordinary compatible history prints `Welcome local`. An existing default change accompanying added history is silently discarded (`Welcome local`).

This is a behavior baseline, not an acceptance checker. Original raw results and fixture must remain frozen; evaluate candidate against the predeclared matrix in experiment 019 and add independent holdouts separately. Runtime was approximately 6 seconds for 26 cases; no rendering, native VS Code, memory, adoption or satisfaction claim is supported.

The original trace is retained. The decision probe adds fixed assertions and reads
effective fields from the disposable library because CLI show does not expose
placeholder definitions. It removes the files after evaluation.

```sh
node .product/evaluations/backup-placeholder-metadata-v1/check.mjs <packaged-cli> <source-revision>
node .product/evaluations/backup-placeholder-metadata-v1/browser.mjs <extension-dist> <source-revision>
```

The asserted CLI baseline passes 10/26. The Chromium baseline passes 0/4.
It observes the on-screen default field after reload and exposes an additional
loss on compatible history. A new placeholder appears, but its imported
default is empty in both merge modes. These probes were registered before
changing product source for this experiment.

[Original trace](baseline.json) · [Asserted CLI baseline](baseline-asserted.json) ·
[Browser baseline](browser-baseline.json)

Run `independent.mjs <built-source-root> <output-json>` and
`independent-browser.mjs <extension-dist> <output-json>` using each script's
full path from the repository. Both load the frozen independent fixture.

[First CLI candidate](candidate.json) · [Revised CLI](revised.json) ·
[Revised browser](browser-revised.json) · [Independent baseline](independent-baseline.json) ·
[First independent candidate](independent-first-candidate.json) ·
[Revised independent candidate](independent-revised.json) · [Independent browser](independent-browser.json)
