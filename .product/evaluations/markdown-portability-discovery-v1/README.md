# Selected Markdown portability discovery

Actual headless authoring and **Export selected Markdown** produced three selected files. The default empty alias/tag file is rejected as malformed YAML by both installed safe parsers. Ordinary nonempty lists round-trip exactly. Accepted tag strings containing mapping/comment/boolean-looking syntax change values or types when parsed. All three Markdown bodies, generated filenames, selected-only contents and saved-state privacy/read-only checks pass. [Download observations](discovery.json) · [Independent parser agreement](parser-agreement.json)

## Actual authored files

| Authored metadata | Independent parse result |
| --- | --- |
| Empty aliases and tags | Two YAML semantic errors. Each empty list is emitted as unindented `[]` on the line after its mapping key. |
| Alias `/md-short` with tags `review`, `local` | Exact id, command, alias/tag string arrays and default version. |
| Alias `/md-edge` with accepted tags `review: source`, `phase #1`, `true`, `false`, `null`, `001` | Valid YAML, but tags become a mapping, truncated string `phase`, booleans, null and number 1. |

All inputs were authored through actual New, title, command, alias/tag fields, body and Save. Stored metadata is checked against the entered strings before export. The browser accepts these tags and stores each exact string. The downloaded metadata therefore changes during serialization/parsing, without a saved-library mutation.

The exact actual downloads are [empty lists](empty-lists.md), [ordinary lists](ordinary-lists.md) and [structured-looking tags](yaml-looking-tags.md), respectively 193, 231 and 293 bytes. Every filename is its actual selected saved id plus `.md`. The body is checked independently after the first closing frontmatter delimiter and the generated title heading. The third body deliberately contains its own `---` line, which survives exactly. No other saved prompt id, command or complete body is carried in any file, and no settings fields appear. All saved prompt records and preferences stay exact after export.

## Parser validity and earlier tests

The existing saved-export suite freezes expected Markdown bytes by reproducing the current formatter. That establishes saved-record selection and download fidelity, while an independent frontmatter parser can test a different contract boundary. These new observations do not alter the earlier saved-export score.

The primary parser is already installed `yaml` 1.10.2 using YAML 1.2 core schema, disabled merge behavior and zero alias expansion. Known valid empty-array and quoted-tag controls both pass before browser launch. The second already installed `js-yaml` 4.1.0 uses its safe core schema and audits the original downloaded bytes offline. It agrees on all three outcomes. No custom types, remote content or new dependency is involved. Thus the observed malformed-empty and changed-tag results are not explained by a disconnected or universally failing parser.

The raw assertion summary is 35/42. An unparseable document causes several dependent identity/list checks to fail. That count is retained as a synthetic observation summary. It does not estimate how often people use Markdown metadata or justify an unrelated feature. The readable body still exists even when its frontmatter is not interoperable YAML.

## Source identity and observer limits

The actual requested archive was `/tmp/promptdeck-071-accepted-NDqe7Z`, accepted integrated source `45821783d4ee7163389b275e1279d22e2de84b3c`. Options asset `options-A0RUmO9h.js` has SHA-256 `a6fefbd3a191a289203b307283c0dd6ed32ac8b9d1230b34e9de5260fe66a0be`. It matches the accepted O71 integration receipt and is unchanged through O72.

The first invocation supplied older O71 candidate `4356493` as revision metadata. The [original raw](first-mislabeled-source.json) remains untouched. The corrected discovery changes revision metadata only, with the original supplied value retained. Exact archive options bytes and main/Sidebar/exporter source hashes independently match accepted `45821783`; the main and Sidebar hashes differ from the old label. The [provenance](provenance.json) preserves those checks and both records. No browser rerun or measurement change was needed to correct identity.

A preliminary parser-version lookup used a package subpath blocked by its exports map. Reading the metadata next to the installed resolved entry supplied its exact version before any browser launch. There were no runtime parser repairs, page errors or retries during the single actual three-prompt observation. The portable observer records parser and source hashes so the executed parser remains reviewable.

## Bounds and reproduction

Chromium launched with explicit `headless: true` in an owned temporary MV3 profile. Actual runtime/save/export handlers ran unchanged. Clipboard read/write APIs, legacy clipboard commands and clipboard events were blocked and recorded before manager code. All three files recorded zero clipboard attempts. No native app/window, physical device input/focus, authenticated profile, real user data, clipboard backend or external site was used. Every owned browser/profile resource closed and was removed.

Only three small own records were tested. YAML strings with other syntax, foreign frontmatter consumers, Markdown reimport and human preference are unmeasured. Root product management decides any next experiment after this evidence. No product source, ledger, parser dependency or export behavior was changed here.

```sh
node .product/evaluations/markdown-portability-discovery-v1/run.mjs SOURCE FULL_REVISION OUTPUT.json
node .product/evaluations/markdown-portability-discovery-v1/audit-downloads.mjs
```

The runner creates `OUTPUT.json.artifacts/` with the actual files. The offline audit uses the committed original downloads and first raw record. Both parsers must already resolve in the execution environment; missing parser capability fails before headless browser work.
