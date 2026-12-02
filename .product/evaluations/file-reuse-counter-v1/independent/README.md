# Independent native repeated-use counter checks

Prepared and frozen before baseline or candidate inspection. Three valid records use distinct native-only text and initial counters. Their defaults contain Unicode and a newline, with a different historical version, aliases, tags and explicit settings.

| Initial usageCount | Initial useCount | After first Insert | After second Insert |
| ---: | ---: | --- | --- |
| 7 | absent | usage 8, use 8 | usage 9, use 9 |
| 3 | 0 | usage 4, use 4 | usage 5, use 5 |
| 2 | 11 | usage 3, use 12 | usage 4, use 13 |

Each use runs actual `promptdeck.insertPrompt` against a fresh synthetic document in the isolated native VS Code host. The loopback renderer is verified by exact synthetic document title and native workbench URL before input. It records the live canonical query and focused canonical row before sending one Enter. Exact inserted text, native document version/dirty state, both persisted counters, valid lastUsedAt, complete authored prompt/history fields and settings are checked after each of six insertions. No system clipboard write is allowed; the generated bundle's existing write boundary records to a temporary file, which must remain empty.

The same library persists between the two uses and across the three records. The first and second counter snapshots are preserved rather than resetting after every use. Existing counters are supplied as ordinary stored data, so this checks the next operation rather than a migration. The recorded authored comparison excludes only usageCount, useCount and lastUsedAt. Prompt updatedAt and all authored/default/history fields must remain exact.

```sh
node .product/evaluations/file-reuse-counter-v1/independent/run.mjs SOURCE FULL_REVISION /tmp/native-counter.json
```

The runner adapts the existing native alias observer with shorter temporary paths, distinct fixtures and repeated insertions. Profiles and directly spawned native processes are disposed. All three journeys and each constituent predicate must pass. No human usage rate, timing, search ranking quality, clipboard integration or satisfaction claim follows from this fixture. The fixed counter/browser/CLI suite separately owns broad counter combinations and search parity; existing target/readonly and busy-contention controls remain separate gates.
