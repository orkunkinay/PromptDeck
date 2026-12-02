# 073. Preserve structured metadata in selected Markdown exports

## Evidence and hypothesis

Three actual selected Markdown downloads used text authored and saved in the manager. A YAML parser rejects a file whose empty aliases and tags appear as separate unindented `[]` lines. The ordinary populated control parses correctly. In the third file, an accepted colon tag becomes a mapping, a hashtag suffix is lost as a comment, and boolean-like, null-like and numeric tags change type. All three preserve the body and filename, leave the library alone and contain only the selected prompt. [Actual downloads and parser receipts](../evaluations/markdown-portability-discovery-v1/)

Emit a valid YAML empty sequence and preserve authored metadata strings as strings. Quote only when simple plain formatting cannot safely carry a value. The downloaded file should keep the exact selected record metadata, saved title and default body, so ordinary YAML consumers can read its existing front matter. YAML plain scalars have special mapping, comment and type-resolution behavior. Markdown applications can use front matter as structured properties. [YAML 1.2.2 scalars](https://yaml.org/spec/1.2.2/#73-flow-scalar-styles) · [Obsidian property format](https://obsidian.md/help/properties#Property+format)

## Challenge and validation

This is a repair to the existing selected Markdown format. Keep its field names and order, filename, saved-record selection, title and exact default body. Keep the ordinary populated control byte exact. For authored punctuation, numeric-like and boolean-like metadata, verify decoded contents and types in the existing local YAML parser. Test an empty list independently from colon and comment punctuation so a parse failure does not hide type issues. Use a second existing parser on a small independent actual download where available. No product dependency, new format, migration or sharing flow is needed.

Freeze the fixed actual downloads before candidate execution. Require exact selected ID, command, default version ID, alias and tag arrays including empty arrays, and exact title, body, filename and protected scope. Add an independent import or authoring case with two distinguishable prompts and verify saved selection and current draft ownership. All browser tests use isolated headless Chromium and owned fixtures. Preserve first results and native keyboard or pointer events as reported by the browser.

The existing O31 runner predicts exact legacy bytes for fixtures with no aliases. Run it unmodified on both sources. Preserve any expected failure of those historical serialization assertions. Register a separate comparison before implementation that permits only the exact intended empty-array delimiter change in those receipts, verifies the other check values and retains the saved body, clicked-ID, filename, draft and backup round-trip guarantees. Any further unexpected change remains a regression.

Keep evaluation of other Markdown applications and user frequency open. Discard the formatter change if ordinary equivalent exports change unexpectedly or any typed metadata, saved-body, error or selection boundary regresses. The source fix can be reverted independently of evidence and saved prompt data.
