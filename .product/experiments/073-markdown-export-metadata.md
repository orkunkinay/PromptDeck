# 073. Preserve structured metadata in selected Markdown exports

Accepted as `03ca924` after the actual download, independent parser and compatibility comparisons.

## Evidence and hypothesis

Three actual selected Markdown downloads used text authored and saved in the manager. A YAML parser rejects a file whose empty aliases and tags appear as separate unindented `[]` lines. The ordinary populated control parses correctly. In the third file, an accepted colon tag becomes a mapping, a hashtag suffix is lost as a comment, and boolean-like, null-like and numeric tags change type. All three preserve the body and filename, leave the library alone and contain only the selected prompt. [Actual downloads and parser receipts](../evaluations/markdown-portability-discovery-v1/)

Emit a valid YAML empty sequence and preserve authored metadata strings as strings. Quote only when simple plain formatting cannot safely carry a value. The downloaded file should keep the exact selected record metadata, saved title and default body, so ordinary YAML consumers can read its existing front matter. YAML plain scalars have special mapping, comment and type-resolution behavior. Markdown applications can use front matter as structured properties. [YAML 1.2.2 scalars](https://yaml.org/spec/1.2.2/#73-flow-scalar-styles) · [Obsidian property format](https://obsidian.md/help/properties#Property+format)

## Challenge and validation

This is a repair to the existing selected Markdown format. Keep its field names and order, filename, saved-record selection, title and exact default body. Keep the ordinary populated control byte exact. For authored punctuation, numeric-like and boolean-like metadata, verify decoded contents and types in the existing local YAML parser. Test an empty list independently from colon and comment punctuation so a parse failure does not hide type issues. Use a second existing parser on a small independent actual download where available. No product dependency, new format, migration or sharing flow is needed.

Freeze the fixed actual downloads before candidate execution. Require exact selected ID, command, default version ID, alias and tag arrays including empty arrays, and exact title, body, filename and protected scope. Add an independent import or authoring case with two distinguishable prompts and verify saved selection and current draft ownership. All browser tests use isolated headless Chromium and owned fixtures. Preserve first results and native keyboard or pointer events as reported by the browser.

The existing O31 runner predicts exact legacy bytes for fixtures with no aliases. Run it unmodified on both sources. Preserve any expected failure of those historical serialization assertions. Register a separate comparison before implementation that permits only the exact intended empty-array delimiter change in those receipts, verifies the other check values and retains the saved body, clicked-ID, filename, draft and backup round-trip guarantees. Any further unexpected change remains a regression.

Keep evaluation of other Markdown applications and user frequency open. Discard the formatter change if ordinary equivalent exports change unexpectedly or any typed metadata, saved-body, error or selection boundary regresses. The source fix can be reverted independently of evidence and saved prompt data.

## Decision and results

The exporter writes empty alias and tag arrays on their key lines. Common plain metadata keeps its existing presentation. Potentially typed strings, punctuation and unusual characters are quoted and escaped. Metadata keys, order, filenames and selected saved bodies retain their existing values. The fixed actual downloads improve from 1/3 and 39/46 to 3/3 and 46/46. The independent Psych downloads improve from 1/3 and 41/51 to 3/3 and 51/51, including unchanged ordinary bytes and saved-versus-draft behavior. [Fixed actual outputs](../evaluations/markdown-portability-v1/fixed/) · [Independent review](../evaluations/markdown-export-metadata-v1/independent/independent-review.md)

The first candidate passed both actual-download suites. Psych rejected five literal C1 controls or noncharacters that Node YAML accepted. The final implementation explicitly escapes those code points and simplifies its plain-scalar policy. Both readers then preserve all twelve tested strings and exact bodies, up from seven on the first candidate. [Character comparison](../evaluations/markdown-export-metadata-v1/character-final.json)

The frozen O31 suite retains its historical 12/12 baseline and 5/12 score against intentionally repaired serialization. Seven raw byte assertions still expect the invalid empty-alias formatting. The separately frozen comparison passes all 12 and verifies that each affected file changes only that line. The same scorer rejects changed body bytes, a missing download and a failed editor-retention check. Root types, 268 unit tests, 10 scoped headless smoke cases and all stale-import and import-dialog controls pass. Eight optional IndexedDB cases are skipped. The CLI and browser build, package policy and offline VS Code gates pass. [Export compatibility](../evaluations/markdown-export-metadata-v1/legacy-final.json) · [Integrated gates](../evaluations/markdown-export-metadata-v1/integrated-verification.json)

This cycle used owned synthetic files and local YAML readers over about 15 elapsed minutes. Runtime token and monetary accounting were unavailable. Native Markdown applications, live VS Code usability and human adoption or frequency remain unmeasured.

## Evaluation method update

A historic exact-byte test can preserve obsolete formatting alongside valid behavior. Keep the original before and after, predeclare the precise intentional difference, then use a separate comparator with negative controls. Source archives also omit the generated terminal bundle. Verify the packaged CLI hash and named source and browser artifact identities before starting a combined interface check. One incomplete preflight attempt and a discovery revision-label correction remain in the evidence. The benchmark development skill records the check.
