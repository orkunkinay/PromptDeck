# Selected Markdown compatibility

Run the frozen [O31 saved export suite](../saved-export-v1/) on both exact sources. Preserve its raw output and original pass totals. Several fixtures have empty aliases. O31's byte oracle deliberately reproduces the old two-line empty array. O73 repairs that syntax and therefore expects specific old byte predicates to fail.

The prospective compatibility comparison receives both unchanged raw reports. It accepts only moving an empty alias or tag list onto its own key line inside the already delimited front matter. It pairs the actual downloads by scenario, section and filename and requires every other byte to match. Error, JSON backup and CLI round trips, editor snapshots and other original predicates must still pass. It fails a missing file, altered body, any additional mutation or an incomparable pair. Separate fixed and independent YAML readers verify metadata semantics on actual files.

The completed accepted O72 baseline passes all 12 historical cases and uses the same packaged CLI as the scoped comparison. The first invocation supplied a source archive with no compiled CLI. The runner produced an incomplete receipt and ended with `ENOENT` during CLI artifact hashing. It was excluded before scoring, and its incomplete output remains. Build the exact CLI and verify its generated hash before launching this browser benchmark. [Completed baseline](legacy-baseline.json.gz) · [Incomplete invocation](legacy-first-incomplete.json.gz)

The compatibility scorer passes a controlled projection that changes only the seven empty alias lines in actual baseline downloads. It rejects three additional controlled mutations independently, covering changed body bytes, an editor predicate and a missing download. These are evaluator controls rather than results from a product candidate. [Scorer controls](legacy-scorer-controls.json)

```sh
node .product/evaluations/markdown-export-metadata-v1/legacy-comparison.mjs O31_BEFORE.json O31_AFTER.json REPORT.json
```

## Separate character round trip

The first candidate passed the actual browser cases. A formatter-level discovery found that merely quoting several control or noncharacter values still left literal code points that Psych rejected. A separately frozen check sends twelve synthetic tag strings through the actual formatter source and independent local Node YAML and Ruby Psych parsers. Require every decoded string and body exactly, including C0/C1 controls, Unicode separators and ordinary Unicode. This is source-level coverage for string data accepted through existing records. It uses evaluator tools already available here and adds no product dependency.

```sh
node .product/evaluations/markdown-export-metadata-v1/character-roundtrip.mjs SOURCE FULL_REVISION OUTPUT.json
```
