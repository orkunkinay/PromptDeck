# 031. Export saved browser records at activation

Status **Accepted** at `72b6759686dc6d9ec6373357985b2fefbca7a6fb`.

## Evidence and falsifiable hypothesis

O31's [fixed discovery](../evaluations/saved-export-discovery-v1/) uses actual Chromium downloads at `10cc103d66902d94965ef51d0ce76d9d22e9d6b5`. A clean two-version prompt exports correctly. Uncommitted rail label/default changes leak into JSON and change Markdown's body. An uncommitted deletion omits a still-saved version from JSON. The worker still holds both versions. These are synthetic observations, not user-frequency or adoption evidence. The discovery files remain unchanged.

Reading authoritative records at the export boundary, independently of the manager's draft-aware state, should make every successful backup match saved records/settings and every selected Markdown file match the saved clicked record. Export must neither adopt saved data into the editor nor discard local work.

## Bounded proposed change

- JSON reads saved prompts and settings on activation, then passes them to the existing backup formatter/download function. It does not call the manager's state-adopting `load` helper. Both reads must succeed before downloading; failures show an actionable retry message and create no file.
- Markdown captures the selected saved ID at activation, reads the saved library and resolves exactly that ID. A later selection change does not retarget the request: export the clicked prompt if it still exists. A missing clicked ID produces no file and an explanation. Never use `find(...) || firstPrompt`, the rail overlay, or an orphan snapshot.
- Reads are a boundary snapshot, not a new transactional storage protocol. No guarantee is made against a deletion after the authoritative read has already completed. The missing-target fixture delays request dispatch until after deletion to test a genuinely missing read result.
- No draft reload, forced Save, clipboard route, new format, migration, dependencies or architecture. Existing JSON schema/metadata, filenames, Markdown bytes and browser download mechanism stay compatible. Preserve 029 orphan exclusion and 005's narrow keyboard route. Export success is not evidence that an unsaved editor draft was backed up.

## Fixed criteria before implementation

The additive [saved-export-v1 suite](../evaluations/saved-export-v1/) freezes clean, unsaved label/default, pending saved-version deletion, acknowledged Save and passive external Save cases. For each, JSON's prompts/settings equal authoritative records structurally (including exact versions, labels, content, defaults, variables, variants, timestamps and usage fields); Markdown equals the existing exact formatter for the clicked saved ID. Editor fields and pending rail state remain unchanged by export. Actual download names and JSON envelope remain compatible.

Additional fixed controls exercise failed prompt/settings reads (no file + visible error), Markdown A→B during a held read (file A, never B), A deleted before the held read dispatch (no file + visible error), dirty orphan JSON exclusion/hidden Markdown, and 390px keyboard activation of Export backup. Acknowledge Save through the actual Save button and wait for persisted content before exporting. Every downloaded JSON is imported through the normally built tracked CLI into an isolated empty library, then reexported; exact prompt history and settings must survive. No system clipboard or user data is involved.

All named outcomes must pass. Baseline is expected to fail the draft cases and authoritative-read boundaries; no thresholds change after candidate results. Read-error and delay controls wrap only page runtime transport in memory, never product source or native download APIs. They are explicitly injected fault/race tests, distinct from native clean/draft downloads. The first saved prompt is seeded only in a disposable extension profile. The runner records source revision, manifest/scenario/runner hashes, browser version, raw downloads and exact expected/actual comparisons. Baseline execution waits until 029's critical path releases the browser slot.

## Review, regression and rollback

Independent review must challenge saved-vs-draft ownership, clicked-ID identity and error recovery. Require focused tests, typecheck/build/package, fixed browser smoke, 029 exclusion, 025 draft preservation, and actual CLI reimport. A fresh read cannot be claimed atomic across prompts/settings; preserve that limitation unless separately solved. Revert only scoped export handlers if acceptance fails. Preserve failed candidates and fixed discovery. Product management owns final acceptance and ledger changes.

## Baseline freeze

Audited 029 revision `da4fd043d63e500b324885ea39b074a67d937b99`: **5/12 scenarios, 52/69 checks**. Native clean/Save/external-refresh/orphan/narrow controls pass. Draft label/default and version deletion reproduce bad files; every ordinary JSON file reimports faithfully through the packaged CLI, including erroneous omitted history. Current synchronous export does not perform the new authoritative reads, so injected error/delay guardrails are not reached; do not describe those as observed native read failures. Callback/Promise fault transport preflight passes 4/4. [Raw baseline and preserved driver corrections](../evaluations/saved-export-v1/) distinguish asynchronous fixture effects from export. Discovery bytes, fixed scenarios and product source remain unchanged.

## Results and decision

Backup JSON now reads the saved prompts and settings. Markdown reads the saved
record selected when the user clicked. A failed read or a missing selected
record produces no file and shows an actionable message. The editor and
version rail retain their draft state.

Fixed interface checks improved from **5/12 to 12/12** scenarios and
**52/69 to 69/69** assertions with identical drivers and fixtures. Seven
ordinary JSON downloads preserved authoritative prompt histories and settings
through CLI reimport. The error scenarios held or rejected requests in an
isolated browser and verified explicit retry. The clicked record remained the
Markdown target after switching to another record. Deleting the clicked record
before its read produced no file. [Fixed evidence](../evaluations/saved-export-v1/)

The first candidate fixed the files but left three error messages offscreen
after editing lower fields. The final build shows a dismissible alert inside
the viewport while the draft and export-button focus stay in place.
Independent checks improved **1/8 to 5/8 to 8/8** across baseline, first
candidate and final. Additional desktop and 390-pixel feedback checks passed
**2/2**, including persistence, keyboard dismissal and a successful retry.
[Independent review](../evaluations/saved-export-v1/independent-comparison.md) ·
[390-pixel feedback screenshot](../evaluations/saved-export-v1/independent-feedback-390.png)

The final build passed 225 unit tests, 12 Chromium smoke tests, both
typechecks, production browser build, package policy, and CLI and VS Code
builds. Six optional IndexedDB unit cases were skipped. Backup access v2
passed 4/4 and concurrent editor draft checks passed 6/6. Fixed v1 held at
search 9/10, CLI 4/4 and browser 6/6. The enabled export surfaces, output format
and filenames are the existing ones. The separate prompt and settings reads
can represent different instants. Native download UI outside Chromium, large
library export latency and screen-reader announcements remain unmeasured.
