# 031. Export saved browser records at activation

Status: preregistered with frozen baseline; no product change or candidate outcome.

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
