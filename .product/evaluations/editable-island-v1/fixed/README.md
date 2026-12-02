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

## First baseline observation

The [first actual post-O65 run](baseline-first-observer.json) on accepted `72dcbbd199e7764117d7c6a1a3f8b6d6654d7339`, content SHA-256 `bddd0e78e3a8bf5865853cb180a6b39850e2959ec17504f3e987d3b0e6eb4509`, records 5/9 groups and 41/60 checks. All three locked paths reproduce mutation of the same connected false node, extension input, usage and Enter consumption. The five valid writable controls pass. No clipboard attempt occurred, and all browser/profile/server cleanup receipts are true.

The ninth setup has a fixture limitation. Its target initially contains only one plain space after the locked neighbor. Actual browser typing removes that whitespace-only delimiter, producing `lead LOCKED_NEIGHBOR;;alpha`. This text lacks the plausible-start boundary required for a valid command. Its failed ready/insertion checks cannot establish product behavior for a legitimate command after the locked node. The original raw and [provenance](baseline-first-provenance.json) preserve initial selection, target markup, actual native input and text. The frozen fixture and runner remain unchanged in this artifact; a corrected setup must be versioned before candidate comparison.

## Frozen delimiter calibration

Fixture revision 2 changes only the after-neighbor target's initial text from one plain space to ` suffix `. Its expected exact output correspondingly includes ` suffix `. This gives native typing a visible preceding word and delimiter while retaining the original task of inserting a legitimate typed command after a locked neighbor. All acceptance predicates, the other eight product scenarios, host-only pairs and runner stay unchanged. [The first fixture](scenarios-first.json) is preserved.

The full corrected nine-group baseline is pending a dedicated correctness slot after the separate O66 timing run. It must run once against the same accepted comparator before a candidate is evaluated. No launch occurred while freezing this calibration.

The [full visible-suffix baseline](baseline-visible-suffix-observer.json) also records 5/9 and 41/60. The browser removes the trailing ASCII space on first semicolon insertion even after the visible word, leaving `lead LOCKED_NEIGHBOR suffix;;alpha`. This remains a setup limitation, not evidence of legitimate after-neighbor behavior. [Measured limitation](visible-suffix-observer-limit.json) retains the actual prepared and typed text, native input, exact hashes and cleanup. All nine groups ran once with this calibration; further setup changes require a native host-only delimiter preflight before another comparison.

## Frozen punctuation delimiter calibration

Fixture revision 3 replaces the after-neighbor target's trailing ASCII whitespace with a persistent colon, ` suffix:`. The parser explicitly supports this punctuation boundary. Its declared exact output is `lead LOCKED_NEIGHBOR suffix:BODY_ALPHA`. No other case, runner predicate or success criterion changes. [Fixture revision 2](scenarios-visible-suffix.json) remains available.

A [host-only typing preflight](delimiter-preflight.json) loaded the same calibrated markup without product content. Seven trusted native input events produced exact `lead LOCKED_NEIGHBOR suffix:;;alpha`, with zero clipboard attempts. This verifies the actual command boundary before the full matched baseline. The [portable preflight](delimiter-preflight.mjs) uses explicit headless Chromium and closes its browser. Fixture revision 3 must be used for both final baseline and candidate.

## Matched baseline

The [full calibrated baseline](baseline.json) on the same accepted post-O65 source completes all nine product groups and three host-only controls. It records **6/9 groups and 45/60 checks**. All six writable controls now pass with the declared exact outputs, including a legitimate typed command after the locked neighbor. The three locked paths each mutate the original connected false node, emit extension input, send one usage and consume Enter. Their paired host-only outcomes keep the locked node exact and deliver the host key. All twelve observations record zero clipboard attempts. [Exact provenance](baseline-provenance.json)

This is the comparator for the final candidate: fixture revision 3, unchanged runner predicates, source `72dcbbd199e7764117d7c6a1a3f8b6d6654d7339` and content hash `bddd0e78e3a8bf5865853cb180a6b39850e2959ec17504f3e987d3b0e6eb4509`. It ran once after the recorded colon preflight. The earlier two full whitespace setup runs remain preserved as observer calibration history. All owned headless contexts, profile files and server closed.

## First candidate

The [first scoped candidate](candidate-first.json), source `b07c2422491d34c544cb07a368c449ad5fad0413` and content `f952fd3adea73b706a9e1f6a905cb9b9f56a9deba869a2715e36766ef88030ae`, passes **9/9 groups and 60/60 checks**. All three locked paths preserve their exact connected node and match paired host-only effects. Enter reaches the host with zero extension input, usage or clipboard. All six writable controls retain exact output, one usage and neighboring locked nodes. [Candidate provenance](candidate-first-provenance.json) verifies that runner and calibrated fixture hashes match the definitive baseline. The candidate ran once without observer repair or retry, and all owned browser resources closed. Independent review and remaining regression gates are recorded separately.

## Final candidate replay

The [final replay](final.json) at source `438b2b97d5351b05e9988326f9423b9e802618df`, production content `793deb7eaa9fb7574da99747fbe84215b7d44bbd572b0c129ac87088029daa36`, passes the same **9/9 groups and 60/60 checks**. [Final provenance](final-provenance.json) confirms matched baseline runner/fixture hashes, zero clipboard attempts and closed resources. This was one run of the unchanged calibrated suite after the product revision; earlier artifacts remain intact.
