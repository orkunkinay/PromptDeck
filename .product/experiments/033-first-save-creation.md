# 033. Create saved prompts on explicit first Save

Status **Accepted** at `606b68d74ec535b1ae6c16fc2f86ea55bbb2dcc1`.

## Evidence and hypothesis

[Frozen discovery](../evaluations/new-prompt-abandonment-discovery-v1/) at `ae4a8b3b8195cc9c529ddeb52cc61b80e94f3ed3` shows New immediately persists an empty v1. Switching away without Save and reloading leaves it searchable; palette Enter removes the trigger, inserts nothing and increments use. A normal first Save creates useful v2 after an unused empty v1. Explicitly saving empty also produces empty v2. These actual Chromium observations are synthetic, not feedback, frequency or user satisfaction.

Hypothesis: New should open an explicitly unsaved, tab-local editor draft. Only an explicit successful Save creates the first real saved version, with exactly the submitted content. This prevents abandoned editors from becoming reusable blank records while preserving intentional empty prompts. The draft is not a deleted saved prompt and must not activate 029's orphan warning/blocked-Save behavior.

## Proposed bounded contract to review

- New opens a usable editor without persisting a provisional record/version, notifying other tabs of a saved prompt or reporting a saved creation. Saved lists/search, exports and palette retrieval contain only authoritative records. Markdown for the unsaved draft is unavailable. Do not export fake history.
- Explicit first Save creates one saved record and one real v1 containing exact submitted text, including empty/whitespace and Unicode. Variable/variant definitions survive. A later ordinary major Save creates v2 preserving v1. Explicit empty first Save and legacy imported empty prompts remain valid and reusable; do not filter all empty records from search or delete old empty history.
- Creation must atomically require absent identity and available command/alias tokens. Two tab-local drafts may choose the same suggested command or ID. Saving the second cannot update/overwrite the first. Keep its draft and show an actionable conflict; an explicit different command can resolve the collision without altering the first saved prompt.
- The reviewed first-create wire contract is `PROMPTS_SAVE` with `expectedPrompt: null`, distinct from an omitted unguarded upsert and a saved-record expected snapshot. Generate draft identity independently of command. Atomic expected-absence and case/alias ownership receive focused runtime holdouts alongside the two-tab UI path.
- Capture the submitted first Save separately from later typing. On acknowledgement, retain later fields as an unsaved draft attached to the new saved baseline; its next Save extends real history. A precommit error leaves no record and retains the editor for an explicit retry. A lost reply after a real commit must not automatically replay creation or create another version. Show unconfirmed state and require authoritative reconciliation before retrying.
- An untouched blank new draft can be left without confirmation. Once any new-draft field is edited, sidebar/New require explicit discard or Cancel; Cancel retains all fields and selection, and discard proceeds without writing. Existing saved-record navigation stays unchanged. Browser close/reload has no new warning or persistent recovery. A clear notice explains that the unsaved draft lives only in this tab. Unconfirmed first Save feedback requires reading saved state before deciding whether an explicit retry is safe. Do not disguise a draft as a saved record merely to reuse a component. Preserve saved-record 024/025 conflict protections, 029 deleted-draft protection and 031 authoritative exports.

## Fixed evaluation before product changes

The additive [first-save-creation-v1 suite](../evaluations/first-save-creation-v1/) runs actual New/Save/sidebar/reload/import/palette/download journeys in a disposable extension profile and localhost textarea. It observes saved state by exact command/ID, captures runtime write attempts and records content/history rather than trusting status text. Fixed cases cover blank abandonment by sidebar/reload, edited-new-draft sidebar/New Cancel/discard, unsaved nonempty export/other-tab exclusion, nonempty first Save/reuse, intentional empty first Save, whitespace/Unicode first Save, variable/variant metadata, real v1→v2 history, legacy imported empty reuse, two-tab same-command collision, held Save/later input, precommit failure/retry, committed-but-unconfirmed Save/no replay, and first-saved-then-dirty remote deletion.

All named acceptance checks must pass. Keep raw failures and discovery unchanged. Fault/hold/lost-reply injections are page-local callback-aware transport wrappers; they do not replace the repository, actual successful writes, palette insertion or browser downloads. Verify wrappers separately, and label synthetic fault boundaries independently from native ordinary UI paths. No system clipboard, real user profile or external site is used. Actual payload text is compared exactly; textarea newline normalization is reported separately from file bytes. No screen-reader, latency, adoption or retention claim follows.

The original 029 baseline/recent-creation fixture remains frozen, because it intentionally relied on New already creating a saved record. The additive remote-deletion control explicitly performs successful first Save before dirtying six fields and deleting from another manager tab. It proves the same saved-record protection without reinterpreting 029's old measurements. Do not weaken or silently rewrite old scenarios to make a changed lifecycle appear compatible.

Reviewed additions distinguish a confirmed native write followed by manager-list-refresh failure from a genuinely unknown reply, and check a late first-Save acknowledgement after intentional sidebar departure or a new draft stage. A durable database write followed by invalidation failure also needs a separately labeled postcommit holdout: acknowledge known commit, avoid automatic creation replay, preserve the submitted result and expose the refresh problem. These tests must not turn an already durable creation into an uncommitted retry. No prior accepted files are edited.

## Acceptance and rollback

Independent review should challenge same-ID/command races, immediate empty Save, asynchronous first Save ownership and failed/uncertain recovery. Before acceptance require focused unit checks, typecheck/build/package/browser smoke, 024/025 saved-edit guards, 029 saved-then-dirty deletion, 031 saved-export suite, and CLI023/028 empty/exact compatibility. Avoid new dependencies, migrations or broad editor refactors. Roll back only scoped lifecycle/first-write guards if the hypothesis fails; no previously saved user data is removed. Product management owns design, acceptance and the ledger.

## First candidate concurrency challenge

The additive holdout in `1c85922` holds the response after the first real Save,
opens a newer draft, then holds the first Save's list response. The newer draft
saves before that older list is released. The selected editor and saved rows
must reflect the newer save. Both stored records must remain intact.

The first candidate at `5511284` switched from the newer saved prompt to the
older one and removed the newer row from view after releasing the response.
Both stored records were unchanged. This blocked acceptance and motivated
ordering state publication by refresh request and confirmed save.
[First result](../evaluations/first-save-creation-v1/ordered-refresh-first.json)

## Results and decision

New opens a draft in the current tab. The library and palette first see it
after Save creates the submitted `v1`. Existing and explicitly saved empty
prompts remain reusable. Leaving an edited new draft in the manager asks for
an explicit decision. Confirmation is unnecessary when leaving an untouched
draft. An uncertain save keeps the draft and offers a read-only check.

The paired Chromium suite improved from **1/24 to 24/24** journeys and
**33/95 to 95/95** assertions. The baseline includes new lifecycle expectations,
so those counts describe the contract under test. An abandoned prompt stayed
out of storage, exports and the palette. A deliberate empty Save and an
imported empty prompt remained usable. Two-tab command and alias collisions
kept the existing record intact. Failed and held requests preserved edits.
[Fixed suite and observer records](../evaluations/first-save-creation-v1/)

The revised candidate kept both saved records and the newer selected editor
after releasing the older list response. The native runtime checks passed
**4/4**. Independent storage and actual editor races passed **6/6** and
**4/4**. Confirmed writes survived refresh or notification failure. Lost
replies remained uncertain without replay. The exact saved ID and a separate
explicit selection resolved the lost-response outcome. [Ordered replay](../evaluations/first-save-creation-v1/ordered-refresh-revised.json)

The exact build passed 230 unit tests, 12 Chromium smoke tests, root and VS
Code typechecks, production browser build and package policy, and CLI and VS
Code builds. Eight optional IndexedDB unit cases were skipped. Native 024,
025, 029 supplemental and 031 guards passed **1/1**, **6/6**, **9/9** and
**12/12**. The additive 029 journey saved a new prompt before deleting it
remotely. CLI capture and exact printing passed **9/9**, **4/4** and **43/43**
across the two capture checks and print suite. Fixed v1 remained search 9/10,
CLI 4/4 and browser 6/6.

The draft lives in one tab until first Save, so closing or reloading discards
it. Saved empty content and tab-local draft absence have separate contracts.
The tests measure synthetic browser journeys and exact stored data. Human
discoverability, browser crash recovery and assistive-technology behavior
remain unmeasured.

## Frozen baseline before candidate

Exact `ae4a8b3b8195cc9c529ddeb52cc61b80e94f3ed3`: [24 actual UI scenarios](../evaluations/first-save-creation-v1/baseline.json), **1/24 scenarios, 33/95 checks**, plus [first-create runtime contract](../evaluations/first-save-creation-v1/runtime-baseline.json), **0/4**. Existing normal/empty/Unicode insertion, metadata, collision feedback, held acknowledgement ownership, unknown-response no-replay and saved-first dirty deletion subchecks pass; eager creation and blank history make the new lifecycle contract fail. Known commit followed by list/notification failure lacks truthful saved-with-refresh-failure feedback. Callback fault controls pass 3/3. Null expected-absence is currently rejected at message validation; negative schema rejections are not accepted as ownership proof.

The reviewed additions and driver corrections are explained with preserved raw attempts in [evaluation notes](../evaluations/first-save-creation-v1/). Discovery and original 029 baseline are untouched. The additive deletion case deliberately saves first. No product source was changed to collect this baseline. Independent review and implementation decisions remain separate.
