# Saved sidebar draft protection fixed v1

Prepared before any runtime or candidate execution under preregistration1270d70. O81/O82 observers and first raw remain untouched. Uses the calibrated complete metadata generator from manager-fixture-preflight-v1; offline fixture checks pass, with both persisted titles below30characters and required createdBy/changelog retained.

```sh
node .product/evaluations/saved-draft-sidebar-protection-v1/fixed/preflight.mjs
node .product/evaluations/saved-draft-sidebar-protection-v1/fixed/run.mjs EXACT_SOURCE_ROOT EXACT_REVISION OPTIONS_SHA256 EXECUTABLE_SHA256 NEW_RAW_JSON
node .product/evaluations/saved-draft-sidebar-protection-v1/fixed/score.mjs NEW_RAW_JSON NEW_SCORE_JSON
```

Five fixed fresh-profile journeys:

- Dirty text/metadata A: click the same active row without a question or draft change, then B and Cancel through owned browser dialog protocol. Exact four authored fields, unsaved indicator, selected A and query remain; invoking B row retains browser-local focus. Return to A still preserves the draft.
- Independent dirty A: affirm one truthful discard question, select exact B, return A clean from persisted state, with exact full saved library/query and zero mutation attempts.
- Version-rail-only label edit: confirm discard, B then A. Exact saved v1 label/default/version history reappears, unsaved state disappears and no stale rail proposal survives; full library stays exact. This avoids adding a second version solely to exercise a label edit.
- Clean A→B→A: immediate, no question, no write, exact fields/store/query.
- Own completed Save→B→A: acknowledged exact edited title/body/aliases and version changelog before navigation; one deliberate PROMPTS_SAVE, no question, saved edited state survives cleanly.

The query is o81, which keeps both exact command rows available. Select only the unique visible button containing the exact nested command. Runtime preflight verifies actual persisted A/B records, bare editor command, selected row, title/body/aliases before gestures; dirty preflight verifies all authored text and visible Unsaved changes. Snapshots record query, rail labels/default, actual active/focused command, all fields, full library and every runtime reply/request. Scoring compares values rather than caret normalization for ordinary navigation. It separately checks exact chosen default and saved versions via the full library.

Only affirmative-discard and rail-discard dialogs are accepted; Cancel, clean and Save controls dismiss any dialog and record it, so unexpected questions fail their frozen policy. Questions use the isolated headless dialog protocol with wholly synthetic data; no user data is discarded. Playwright browser-local trusted events are observed, nonzero and at least two navigation clicks. No native device/global input/window interaction occurs.

Reuse guarded runtime plumbing from the reviewed O82 observer: pinned actual options/executable hashes before launch; fresh owned profile per case; no granted permissions; exact own-extension-origin page route only; all navigator clipboard methods and execCommand copy/cut/paste denied without delegation; seven-route owned preflight; exclusive0600 new output;90-second overall watchdog,4MiB output cap, five-second page/cleanup bounds and15-second launch bound. Record close event, successful close, no owned pages and removed profile. Preserve partial raw on any first fault and report before repair. Fixture setup writes only the owned synthetic extension store; measured non-Save journeys must attempt no mutation. No product, ledger, user session, real clipboard or network operation is part of this suite.

No browser trial has run. Baseline/candidate must use the same frozen runner/scorer and separate exact released artifacts. Offline preparation consists only of syntax and complete fixture-shape checks using the already actual-validator-calibrated generator. Independent different fields/keyboard/in-flight Save and O25/O29/O33/O39 regressions remain separate requirements. This experiment covers saved-sidebar selection only; New, close/reload and multi-draft storage are outside scope. No latency, adoption or natural-frequency inference is made.

## First prelaunch fault and separately frozen path calibration

The first203d713 release stopped before profile creation or browser launch: the fixture import was correct, but a separately inherited provenance readFile URL used one parent directory instead of two. The output had already been exclusively reserved and remained0bytes; the scorer consequently rejected incomplete JSON. Original runner, blank raw, stdout/stderr and compact fault receipt are retained under observer-history/. No case, gesture or setup mutation executed; no product behavior follows from this attempt.

A separate calibration changes exactly that provenance URL to match the existing correct import. Offline direct read of the exact resolved URL confirms generator SHA8a5dc54a23f9793e806068bbd4b08880005f95cae2058ae4fe488e4872aeb26c. The original/current runner comparison proves no other runner change; scorer/scenarios remain exact. The read-only receipt path-calibration.json records hashes. Syntax passes. No browser or app execution occurred during calibration, and a separate root release remains required. One manually transcribed stderr stack line was corrected to its actual640:25 location; no uncertain operation was replayed.

## Single corrected baseline

Separately released corrected runner b58fc5f ran once on accepted8e145e9f0dad71d3bc6882f2d78aa9e435d81a50/options SHA16c3aa166a7d48a010d8a5f93778a52ea6fd74bc1a6d0c84237f376a81ad5c55 with the pinned executable. All five scenarios complete without observer fault. First calibrated raw, unchanged score and provenance are retained as baseline-calibrated-first*.json. Score2/5 cases,43/49 predicates; the original prelaunch fault remains separate.

The dirty same-row click preserves exact unsaved fields without a question, but selecting B silently navigates and loses the draft, so no Cancel occurs. Its failed checks are destination after canceled intention, confirmation policy and retained canceled draft. The affirmative case reaches/reopens correct saved state but offers no discard confirmation. Rail-only navigation offers no question and reopens A with the stale Discarded rail label still present, despite an unchanged durable version library. Clean and own acknowledged-Save controls pass completely. All queries remain o81. NonSave cases attempt zero mutations; Save control records one real acknowledged PROMPTS_SAVE and exact history. All actual initial fixtures pass and trusted navigation clicks are nonzero.

Every case records context close event, successful closure and removed profile; final cleanup completes and watchdog remains false. All page-error, blocked-request and measured clipboard arrays are empty. No additional correction, replay, product or main-ledger edit occurred. These are synthetic baseline findings, not user-incidence or acceptance claims.

## First candidate comparison

Exact candidate c7fa8bfff794ef2e7ba80554b98c74e8c2ee2c6f, options SHAb91434b35e0021da678e194d74db61f98b439959e7de7cd1e66a4d740aeb2bc4, passes5/5 cases and49/49 predicates against calibrated baseline2/5,43/49. The first raw/score/provenance are candidate-first*.json. Runner, scenarios and scorer match b58fc5f byte-for-byte. All five journeys completed without a fault, repair or replay.

Same-row clicking asks no question and retains the draft. Canceling the one B-discard question preserves exact title/body/aliases/note, unsaved state, query and active A, with focus remaining on invoking B. Affirmative departure asks once, reaches exact B and reopens clean saved A without changing durable records. Rail-only discard likewise asks once and removes the stale local label, restoring saved labels/default/view with an exact saved version library. Clean and acknowledged-Save controls remain direct with zero dialogs. The Save control preserves exact authored version history and issues one deliberate PROMPTS_SAVE; every other scenario attempts zero writes. Query remains o81 throughout.

Every initial persisted/editor fixture check passes; browser-local gestures are trusted and nonzero. All five actual close events, returned context closes and profile removals are recorded. Page errors, denied external requests and measured clipboard calls are empty; overall watchdog false. The registered synthetic fixed contract passes, with independent keyboard/in-flight-save and existing draft-regression checks remaining separate acceptance requirements. No human incidence, satisfaction or real-world timing claim is made, and no product/main ledger was edited by this evaluation.
