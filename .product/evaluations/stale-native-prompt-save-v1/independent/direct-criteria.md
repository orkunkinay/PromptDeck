# Direct virtual filesystem compatibility

Frozen after source review identified the read resolver change and before executing this control. The accepted provider's public direct reads resolve a partial command through the core resolver. A single valid `/portable-origin` record therefore has a canonical URI and a valid partial `/portable-origi.prompt.md` URI.

The actual isolated native host calls `workspace.fs.readFile` on both URIs. They must return identical current serialized text and leave library bytes exact. No native prompt document is opened. It then writes a changed valid canonical representation through `workspace.fs.writeFile` at the fuzzy URI. The resolved canonical record, existing minor version/history behavior, settings and no-clipboard boundary must remain compatible. This explicitly exercises a direct provider caller with no editor session.

The readonly and write outcomes are recorded separately, including an independent captured read error. A read error does not skip the write control. This permits a candidate to demonstrate precisely which public contract regressed. The control adds no native editor or origin-rebinding exception.

```sh
node .product/evaluations/stale-native-prompt-save-v1/independent/direct-run.mjs SOURCE FULL_REVISION /tmp/direct-provider.json
```

Use the same fixture and predicates for accepted baseline and final candidate. No source-only result can replace an actual provider call.
