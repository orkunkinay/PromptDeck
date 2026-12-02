# Selected Markdown compatibility

Run the frozen [O31 saved export suite](../saved-export-v1/) on both exact sources. Preserve its raw output and original pass totals. Several fixtures have empty aliases. O31's byte oracle deliberately reproduces the old two-line empty array. O73 repairs that syntax and therefore expects specific old byte predicates to fail.

The prospective compatibility comparison receives both unchanged raw reports. It accepts only moving an empty alias or tag list onto its own key line inside the already delimited front matter. It pairs the actual downloads by scenario, section and filename and requires every other byte to match. Error, JSON backup and CLI round trips, editor snapshots and other original predicates must still pass. It fails a missing file, altered body, any additional mutation or an incomparable pair. Separate fixed and independent YAML readers verify metadata semantics on actual files.

```sh
node .product/evaluations/markdown-export-metadata-v1/legacy-comparison.mjs O31_BEFORE.json O31_AFTER.json REPORT.json
```
