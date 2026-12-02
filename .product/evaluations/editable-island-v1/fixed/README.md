# Locked editor island fixed suite v1

Prepared before the O67 product trial from [the O64 discovery](../../editable-island-discovery-v1/). The nine product groups in [scenarios.json](scenarios.json) cover three locked-command paths and six writable controls. Each locked path also runs with the production content bundle omitted, producing twelve total headless observations.

The locked paths preserve the original distinction between a fixture-selected false target, a trusted keyup without native text insertion, and actual click → ArrowRight leaving the root active after its false child. The writable controls use actual browser typing into inherited, explicitly re-enabled and plaintext-only editors. Three neighboring controls place legitimate commands before a locked node, after it, and immediately adjacent to its leading boundary. The exact adjacent-before replacement must retain the locked node and its text even though the two nodes' serialized text has no separator.

Each rejected locked path requires its original locked node to remain connected with the same identity, outer markup and text, zero extension input, usage and clipboard, and ordinary trusted Enter delivery to the host. The paired host-only observation supplies the expected root markup, focus, selection and native input effects after Enter. A normal host newline outside the locked region is allowed. The suite does not compare post-Enter root markup to its pre-Enter value. The comparison uses the same actions and initial fixture with the bundle omitted.

Writable controls require the declared exact resulting root text, one outgoing Alpha usage request, consumed trusted Enter, zero clipboard and exact locked neighbor identity/markup/text where present. Re-enabled editing deliberately permits the nested editable region to change. Its false ancestor is not treated as an immutable neighbor.

The runner reads the selected archive's actual production content bundle, verifies script/fixture/content hashes in the report, installs clipboard barriers before loading product code and launches Chromium with explicit `headless: true`. Prompt/settings replies and usage acknowledgements are mocked. Outgoing usage is measured independently from persisted counters. All navigator read/write clipboard APIs, legacy copy/cut/paste commands and DOM clipboard events are blocked and recorded. No desktop/native control, authenticated browser, real library or OS clipboard is involved.

```sh
node .product/evaluations/editable-island-v1/fixed/run.mjs SOURCE FULL_REVISION OUTPUT.json
```

The fixture and runner are frozen before launch. The next baseline must use the explicitly released accepted post-O65 archive. Preparation only includes syntax validation and JSON parsing; no browser was launched. Interior-range, dynamic-descendant and broader adapter behavior have separate independent holdouts. These are synthetic outcomes, without a prevalence, user satisfaction, timing or real rich-framework claim.
