# 034. Download the existing pre-import safety copy

Status **Accepted** at `3d5526643852529ab5f46df80e0e8ae342bf0c8e`.

## Evidence and hypothesis

[Unchanged discovery](../evaluations/pre-import-recovery-discovery-v1/), preserved in `874f3d6`, observed an actual A→B Replace import at `ae4a8b3b8195cc9c529ddeb52cc61b80e94f3ed3`. Ordinary Export backup correctly downloads saved B. The extension already stores saved A under `promptdeck:last-pre-import-backup`, but no normal manager action retrieves it. Diagnostic storage extraction plus ordinary import preview/REPLACE restores exact A; recovery replaces the single slot with B. Diagnostic extraction is an investigator workaround, not a user-completable recovery route. Frequency and usability satisfaction are unmeasured.

Hypothesis: one nearby download action, shown only when the storage key exists, can expose this existing recovery value without adding restoration logic, backup history or new writes. A user can inspect/reimport that downloaded copy through the existing guarded import journey. The action must describe the copy as before the latest import attempt: 007 can save the snapshot before a stale guarded import is rejected. Do not claim every snapshot precedes a successful import.

## Bounded proposed contract

- Add one clearly named download action next to existing backup/import utilities. Proposed accessible name: `Download pre-import backup`. Show it only when the one slot exists. Use `chrome.storage.local.getBytesInUse(key)` or an equally small presence query so startup and storage-change availability checks do not fetch/parse a possibly large backup string. Detect creation/removal in another tab without a reload.
- Read payload only on explicit activation. Require a string containing a valid supported PromptDeck backup; validate without changing bytes. Download the exact original UTF-8 encoding of that stored string, including its original envelope timestamp, spacing, newlines, history and settings. Never parse/stringify, migrate, sanitize, overwrite or silently delete the stored copy. The filename must distinguish it from an ordinary current-library export.
- Missing, removed, malformed, unsupported or unreadable copies create no file and show an actionable retry/reimport explanation. An activation whose slot was removed before its read must not download current saved data or a previously cached payload as a substitute. The presence hint is not a validity or atomicity guarantee.
- No restore button, automatic import, clipboard action, direct database write, migration, new storage slot/history, dependency or account. Existing ordinary export still returns current saved records/settings; existing preview, safe merge, Replace confirmation and 007 stale guards stay unchanged. The copy contains saved state, not unsaved authoring drafts. Explain that each import attempt can replace this single copy; download it before another import if it matters.

## Fixed seven-case suite before implementation

The additive [pre-import-backup-access-v1 suite](../evaluations/pre-import-backup-access-v1/) freezes: (1) absent/clean state and payload-free startup; (2) actual A→B Replace, exact stored-byte download and ordinary B export, including a valid noncanonical-whitespace byte control; (3) explicit safe recovery through preview/REPLACE, cancel-before-apply and one-slot B retention; (4) malformed string/non-string/invalid-envelope slot, no file and no silent mutation; (5) removed slot during an explicitly held activation read, no file and visible explanation; (6) 390px keyboard disclosure/action and exact download; (7) another tab sees snapshot creation/removal, plus an actual stale import attempt leaves saved data intact and preserves existing one-slot snapshot semantics.

All named assertions must pass. Use exact downloaded UTF-8 bytes and exact saved records/settings as observers, not toast text. No startup payload fetch may be hidden by an alternative broad storage read. In-memory page storage instrumentation records presence/payload calls and holds one activation read without altering native download, import or database code. The held read is an explicitly synthetic race control; ordinary cases use native APIs without fault substitution. Preserve discovery, 007 fixtures and failed runs unchanged. Browser baseline waits for the agreed exact 033 archive; no candidate result informs the criteria.

## Review and decision

Independent challenge must cover large payload startup behavior, invalid/removed copy, byte preservation, normal current export, cross-tab presence and recovery confirmation. Require focused tests, typecheck/build/package/browser smoke, existing 007 stale/uncertain import guards and 031 saved exports. Roll back scoped availability/download wiring if evidence fails; no user data or legacy safety copy is changed. Product management owns design, acceptance and the ledger. No prevalence, adoption, recovery guarantee after another import, latency or accessibility-compliance claim follows from seven synthetic cases.

## Results and decision

The manager shows **Download pre-import backup** when the existing safety slot
is present. Startup queries its size. Activation reads and validates the saved
string, then downloads its original bytes. Another browser tab can make the
action available or remove it. The existing import review and typed Replace
confirmation govern recovery. The next import attempt can replace the slot.
[Chrome storage size API](https://developer.chrome.com/docs/extensions/reference/api/storage/StorageArea)

The paired Chromium suite improved from **1/7 to 7/7** journeys and **28/48 to
48/48** assertions. The first observer searched the sidebar, which excluded
the actual export alert. The paired replay looked for the visible alert and
kept the same acceptance criteria. Both invalid and removed snapshots produced
an in-viewport message and zero files. The 256 KiB startup control read no
snapshot payload. Downloaded recovery bytes restored the previous prompt
history, variants, variables and settings through the normal import workflow.
[Paired evidence](../evaluations/pre-import-backup-access-v1/)

Independent checks passed **8/8**, including exact legacy schema-0 bytes,
both directions of stale startup presence, read-only download and exact
recovery. The 390-pixel route worked by keyboard and kept the failure alert in
view. [Independent review](../evaluations/pre-import-backup-access-v1/independent-review.md)

The exact build passed 230 unit tests, 12 Chromium smoke tests, both
typechecks, production browser build and package policy, and CLI and VS Code
builds. Eight optional IndexedDB unit cases were skipped. Native 007 guards
passed 11/11 and its two-tab UI suite passed 6/6. Saved exports passed 12/12
and backup access passed 4/4. Fixed v1 remained search 9/10, CLI 4/4 and
browser 6/6. The measured browser was Chromium. User discovery and practical
recovery frequency remain unmeasured.
