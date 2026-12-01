# Incoming backup ownership v1

Frozen synthetic corpus, not user feedback. `fixtures.json` preserves the original seven research cases plus valid and ambiguous schema-0 controls. Records contain intentionally conflicting IDs or addresses; do not repair this fixture. No personal library, native clipboard or user browser profile is used.

CLI: `node .product/evaluations/backup-incoming-ownership-v1/run.mjs <packaged-cli> <revision> > /tmp/incoming-results.json`.
Browser: `node .product/evaluations/backup-incoming-ownership-v1/browser.mjs <extension-dist> <revision> > /tmp/incoming-browser.json`.

Baseline source is fixed tracked revision `b6def09b8cbb786094aa132c01328c63a65d8cca`, following the 017 ownership fix and current placeholder followup. CLI was packaged from an isolated git archive (7ms bundle); browser used the existing same-revision dist. CLI runtime approximately 4 seconds, browser approximately 2 seconds. No heavy timing or full build was required.

[CLI baseline](baseline.json): nine cases × three modes. Every preview and apply succeeds; every dry run preserves library bytes. Cross-record primary/primary, primary/alias and case-insensitive alias/alias overlaps remain ambiguous. CLI exact lookup returns the first owner. Duplicate IDs in both merge modes report two additions but persist one record. Replace CLI persists duplicate IDs. Valid unique, repeated aliases within one record and valid schema-0 controls succeed; ambiguous schema-0 also succeeds incorrectly.

[Actual browser baseline](browser-baseline.json): primary/alias and duplicate-ID cases × three modes through manager upload, preview, apply and reload. Every preview preserves state. Token overlap retains both owners. Duplicate-ID merge AND Replace retain only the second record because browser storage is keyed by ID. Browser array order differs from file insertion order, so choosing a first owner is not a cross-surface recovery policy.

The probes deliberately record baseline behavior rather than passing criteria. Candidate evaluation must apply the fixed matrix in experiment 021, including byte equality on rejected CLI applies and record equality after browser rejection/reload. Candidate browser harness may add explicit rejection observation without editing these fixtures or original outputs. Native VS Code and recovery tooling are not measured. Keep earlier research artifacts in /tmp separate from these versioned fixed-source results.

The decision checks run the original fixture corpus with assertions. The CLI
checker verifies the original backup and current library bytes when a file
is rejected. The Chromium checker seeds a previous backup snapshot as another
mutation observer and covers the valid import through each mode.

```sh
node .product/evaluations/backup-incoming-ownership-v1/check.mjs <packaged-cli> <revision>
node .product/evaluations/backup-incoming-ownership-v1/browser-check.mjs <extension-dist> <revision>
```

[Asserted CLI baseline](asserted-baseline.json) · [CLI candidate](candidate.json) ·
[Asserted browser baseline](browser-asserted-baseline.json) · [Browser candidate](browser-candidate.json)

Run the independent scripts using their full paths from the repository.
`independent.mjs` and `independent-diagnostics.mjs` take the built source root
and output path. `independent-browser.mjs` takes the extension dist and
output path. [Independent baseline](independent-baseline.json) ·
[Independent candidate](independent-candidate.json) · [Browser](independent-browser.json) ·
[Diagnostics](independent-diagnostics.json)
