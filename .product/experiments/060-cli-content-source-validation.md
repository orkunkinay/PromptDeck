# 060. Protect CLI capture when a body source is missing

Accepted. Invalid explicit body sources fail before CLI authoring begins.

## Evidence and hypothesis

The packaged CLI accepted a quoted Markdown bullet list passed as a separated `--content` value, reported Added and stored an empty body. The equals and stdin versions stored the exact text. Bare `--content`, bare `--file` and deliberate `--content=` also stored empty bodies. These outcomes were observed in separate synthetic libraries. [Capture discovery](../evaluations/cli-library-option-v1/capture-observation.md)

An explicitly supplied body source should either provide content through the supported syntax or produce an actionable failure before authoring. Separate a missing option value from deliberate empty text and omitted source. This should prevent incorrect success receipts and protect existing prompt drafts.

## Challenge

The generic parser treats a missing separated value as a boolean and reserves dash-prefixed tokens for options. Keep that grammar and return a clear error for an invalid effective source. Show equals syntax for inline text beginning with a dash. Keep explicit empty content and the single dash file stream convention. Validate before reading stdin or opening an editor. Supporting a new ambiguous argument grammar would require separate evidence.

## Criteria to freeze before implementation

1. Packaged `add` and `edit` reject malformed final `--content` and `--file` options with nonzero status and actionable guidance. Include the quoted Markdown bullet reproduction. Keep exact files, target prompt, version history and namespace. Verify no success receipt, private stdin read or invocation of an editor.
2. Preserve exact body bytes for equals syntax, ordinary separated values, a literal inline hyphen, file input and deliberate stdin. Preserve intentional empty inline text and existing behavior for a wholly omitted source. Test a legitimate inline or file path beginning with a hyphen in the equals form. Preserve last-value behavior for repeated valid sources and the established conflict receipt for valid simultaneous content and file options.
3. Compare frozen fixed and independent actual CLI receipts, exact persistence and storage access. Use owned temporary files and subprocess descriptors. Regress backup streams, no-op edit, external edit and target validation. Native UI, physical input, profile and clipboard remain outside the experiment.

## Results and decision

The fixed packaged CLI comparison improved from 36/56 cases and 334/433 checks to 56/56 and 433/433. An independent comparison improved from 13/21 cases and 169/187 checks to 21/21 and 187/187. Malformed source invocations now return status 1 before observed reads, storage or editor operations. The independent private stream checks confirmed natural exit before a read or payload. Baseline runs had stored an empty Markdown body, reported a false no-op on an attempted edit, or opened the owned editor for an invalid source.

Deliberate empty content, equals-form Markdown, literal hyphens, ordinary paths, fresh and existing records, exact versions, file and stdin input, and the owned editor stay usable through supported syntax. Invalid-source guidance shows the appropriate form without echoing source text. Generic parsing and established source-conflict behavior are preserved.

Commit `6fad09a` matches the independently tested CLI bundle. Target validation, backup streams, no-op edit, concurrent editor ownership and Add draft recovery retained their full regression results. The browser content bytes are unchanged. These are synthetic subprocess and filesystem observations. User prevalence remains unmeasured.

[Fixed before and after](../evaluations/cli-content-source-v1/) · [Independent final review](../evaluations/cli-content-source-v1/independent/independent-review.md) · [Integration receipt](../evaluations/cli-content-source-v1/integrated-verification.json)
