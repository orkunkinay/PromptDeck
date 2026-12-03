# Product improvement methods

## 001. Verify the evaluator's assertions

During initial v1 development, the independent review found that a search scenario with an expected count and first result checked only the count. A correct count could hide an incorrect rank. The fixed predicate requires every declared assertion. The first v1 baseline and candidate share the same scenario hash, and their records retain the body-memory failure. The versioned suite also tests an actual CLI miss with a boosted library, where a fresh library would conceal the defect.

Use a deliberate wrong-order case to challenge a future ranking check. Keep the scenario data, artifact hash and implementation revision together. The benchmark skill records this lesson.

## 002. Verify a resumed checkpoint against its evidence

**Hypothesis.** Recording a Git revision and content checksum only improves recovery if the checker verifies both and new checkpoints refer to committed bytes.

An independent forward test advanced a temporary Git clone through interruption, reopen, rejection and an iteration-limit stop. It verified that existing evidence could be recovered at every recorded revision. The original checker still accepted corruption of the reference and checksum.

In a separate temporary clone, changing the SHA-256 to zeros and changing the Git reference to a nonexistent commit each passed the original check. The revised checker rejected both cases. It accepted an intact history even with later working-copy edits, rejected uncommitted evidence at a new checkpoint without changing state, and accepted a committed evidence artifact. Keep the stricter check. It adds no application dependency or network call.

## 002. Challenge the browser refresh evaluation

Use fresh Chromium profiles and run identical scenarios on distinct builds. Cover the symptom with the original title/body trials and independently cover variant, placeholder, save, usage and cross-tab behavior. A genuine external edit still resets a local draft. Track that known boundary explicitly so a passing passive-refresh benchmark cannot imply conflict-safe editing.

## Budget and usefulness

Use targeted probes for decision-making, then run the fixed suite and technical gates for a candidate that warrants retaining. Report the outcomes affected, verified regression boundaries, elapsed session time and available resource measurements. Timing comparisons in v1 include synthetic search CPU and heap samples. They cannot show human effort or model cost. The session ledger records unavailable token and dollar accounting as null.

## 003. Observe blocked actions and their positive controls

**Hypothesis.** An instrumented positive control makes a zero-side-effect result trustworthy by distinguishing a working guard from a disconnected observer.

The independent browser probe recorded zero host Enter events while the miss was visible and one event after Escape followed by Enter. It checked forward and reverse focus, draft text and dismissal separately in textarea and contenteditable fixtures. A guard-only probe would accept zero for either a working guard or an unreachable host listener. Apply the same method to future matcher and UI cases with clipboard, submission or persistence effects.

Start backup access testing with real key traversal and widths on both sides of the relevant breakpoint. The earlier DOM visibility proxy identified a hidden file input. The new probe showed Tab skipping Import backup at 901 pixels and both backup controls disappearing at 900 pixels. That distinction changes the next experiment's scope. [Backup access v1](../evaluations/backup-access-v1/)

## 004. Challenge the accepted input grammar

**Hypothesis.** A named counterexample from the parser's supported grammar can reveal a contract violation even after representative fixed cases pass.

The first strict CLI candidate passed all 18 registered cases. A real subprocess then reported success with native function text for an unsupplied placeholder named `constructor`. A separate independent challenge covered missing and supplied object-property names, saved defaults, optional definitions, and metadata through an edit round trip. The first candidate passed 8/25 of those checks. Its revision passed 25/25 while all 18 registered cases stayed green. This demonstrates why a named counterexample and persisted-state test belong in independent review. Keep the fixed suite and the challenge results separately. [Strict CLI experiment](../experiments/004-cli-strict-variables.md)

## 005. Start native-event observation before interaction

**Hypothesis.** Starting Chromium file chooser observation before the first interaction will remove missed-event measurements while retaining the true first keyboard action.

One of five immediate attempts recorded trusted Enter, the button click, input activation and focus, but missed the chooser event. Early Playwright listener setup recorded five of five immediate attempts, and the independent run completed 49 acceptance checks. Keep early observation in the reusable probe. The findings support a harness timing explanation under the tested conditions.

## 006. Preserve baseline fallback behavior during revisions

The first normalization change preserved most new metadata but silently dropped replacement content for a repairable invalid default version ID. The independent compatibility probe caught this. The accepted revision passes the originally submitted definitions into the existing post-edit normalization and preserves the initial version fallback. Combine UI round trips with a legacy-data case when moving a storage normalizer. [Placeholder metadata experiment](../experiments/006-placeholder-metadata.md)

## 007. Check failure stages around a committed write

The two-tab backup probe showed that checking freshness in the UI cannot protect a later write. The independent runtime probe held two imports to the same expected snapshot and observed one changing commit. It also forced notification rejection after the database commit and a lost reply. Separate feedback for committed and uncertain outcomes, together with one transport attempt for guarded writes, made the failure boundary observable. Keep a persisted state assertion after each response. [Import freshness experiment](../experiments/007-import-freshness.md)

## 008. Test a return to the saved state

The first save-state fixture proved that variants and placeholder metadata were omitted from dirty detection. Independent review added reversals and a new edit immediately after success. Restoring authored values cleared the indicator despite generated timestamps, while a second edit appeared unsaved even during the prior success message. Include positive, reversal and consecutive edit cases when evaluating state feedback. [Save-state experiment](../experiments/008-editor-save-state.md)

## 009. Test focus when controls change availability

The native modal kept manager controls inert. At Tab boundaries Chromium moved focus to the browser chrome, which failed the registered containment criterion. Local wrapping corrected ordinary traversal. An independent check then caught focus loss on the first key after Apply became disabled during a held operation. The final revision focuses the preview heading for that transition. Distinguish browser chrome focus from background application focus and probe the first key while a request is pending. [Modal preview experiment](../experiments/009-import-dialog.md)

## 010. Read accessible names independently of visible values

The Chromium tree displayed the textarea value after its textbox role even when no accessible name existed. The independent check queried names directly and exercised blank fields, repeated labels and duplicate variant names. Check actual role/name identity, keyboard reachability and a saved edit together. [Editor control names experiment](../experiments/010-editor-control-names.md)

## 011. Separate input semantics, retrieval and fresh rendering

The real interaction converted the newline to a space, while assigning input.value directly removed it. Capturing the actual search value preserved the original case and avoided a special-case implementation. The candidate then passed correctness and the warmed cost run. Independent fresh trials exposed a 699 ms common-query render that exceeded the 500 ms cap. Revert code when a representative registered boundary fails, and preserve its positive observations and failed timings. [Remembered content experiment](../experiments/011-remembered-content.md)

## 012. Measure the same output at two layers

The identical-version shortcut had matching output for all 150 independent pairs. Timing the pure diff established the compute mechanism, and timing the actual manager with the same row counts established the browser benefit. The residual DOM work kept browser savings below the compute speedup. Measure each layer separately and preserve the near-match control. [Identical comparison experiment](../experiments/012-identical-version-cost.md)

## 013. Separate editor ownership from refusal

Count the beforeinput proposal, draft and value changes, clipboard writes, and resulting events. The plain-text fixture separated permission to write, refusal, and a host that canceled after applying the proposed edit. The isolated clipboard replacement was installed in the synthetic extension context, which verifies the product's fallback call without touching the system clipboard. Keep a normally allowed field as a positive control. [Text insertion experiment](../experiments/013-text-insertion-veto.md)

## 014. Test offscreen layout with a change in text size

The sidebar containment candidate preserved ordinary row geometry and keyboard traversal, but a larger-font run shortened the scroll range by 650–710 pixels. Future rendering experiments should match total scroll range at both default and enlarged text sizes after scrolling and filtering. The candidate also missed every registered latency improvement target. Preserve the fresh, warm and small-library comparisons when considering another architecture. [Sidebar rendering experiment](../experiments/014-sidebar-rendering.md)

## 015. Measure credential focus and reads separately

A visible palette guard can pass while the controller still reads an excluded field. The independent Chromium probe instrumented the input value getter, runtime messages and clipboard in the isolated extension context. A second holdout moved focus between siblings inside one open shadow root and showed that the outer document did not see that transition. Test text, event paths and same-root focus separately, and preserve an ordinary or opaque positive control. [Credential experiment](../experiments/015-protected-fields.md)

## 016. Observe the final result through every fallback

The first rich-editor guard stopped the mutation and restored the range in its adapter. The clipboard helper subsequently moved focus to its temporary textarea and lost that selection. An independent counterexample also proved that checking for a substring could misclassify a host's different edit as success. Compare exact text after a veto, then verify focus, direction, events and the reported result after the last fallback. Run the same holdout inside an open shadow tree to challenge focus capture. [Rich insertion experiment](../experiments/016-rich-insertion-veto.md)

## 017. Check ownership after an apparently successful operation

The CLI's import report and a successful subsequent execution hid the fact that two prompts owned the same token. Verify dry-run bytes, final prompt identities, resolved body and the on-screen import receipt. Challenge command and alias symmetry and include a matching primary command or compatible history control. Separate an existing ambiguous snapshot from a merge that introduces a new conflicting owner. [Backup ownership experiment](../experiments/017-backup-token-ownership.md)

## 018. Check notification order and delayed completion

The initial clipboard correction passed its isolated cases while the existing native fallback smoke failed. At document capture, PromptDeck read its own insertion notification before the host restored the original command. That transient snapshot dismissed the palette and invalidated the in-flight attempt. Preserve normal host notification and separately identify the adapter's own event. Independently test a true user edit while the clipboard remains pending. Verify visible feedback, command retention and usage only after the copy outcome resolves. [Clipboard experiment](../experiments/018-clipboard-outcomes.md)

## 019. Compare effective configuration after storage normalization

The backup plan and strict rendering caught lost defaults, while the saved browser field exposed missing authored configuration for a newly added history placeholder. The first candidate could still classify empty and absent defaults as different despite equivalent rendering. Freeze that holdout, revise the comparator and keep a nonempty whitespace case. Compare real execution and persisted form values for template portability. [Placeholder backup experiment](../experiments/019-backup-placeholder-metadata.md)

## 020. Assert destination identity in native editor tests

A native command can start in one document and complete in another after a picker. Assert the editor at the start and just before acceptance, plus both documents and usage after the command. The first holdout assumed that returning to a document restores its old view and that opening a split makes it active. Recording the editor instance and pane separated those preparation errors from accepted behavior. [Native targeting experiment](../experiments/020-vscode-insertion-target.md)

## 021. Check file ownership before applying an import mode

An incoming backup with a repeated ID reported two additions while the keyed store kept one. The preflight fixes the issue before planning. The independent test compares existing library and original backup bytes on rejection. The browser test seeds an existing safety snapshot, checks it after the rejection and reload, and uses a real successful import as a positive observer. [Backup validation experiment](../experiments/021-backup-incoming-ownership.md)

## 022. Verify native outcomes beyond the returned boolean

The VS Code request returned true in four fixed read-only cases even though text and document version stayed unchanged at the promise and later. Verify observed state before usage, and preserve an exact-text replacement as an intentional positive control. Test line-ending normalization and multiple selected ranges in the real host. Keep an injected false response separate from actual host evidence. [Insertion outcome experiment](../experiments/022-vscode-insertion-outcome.md)

## 023. Measure the exact stored output of a capture

The packaged CLI printed Added while its new prompt had an empty version. A fuzzy lookup is an insufficient observer for creation. Find the stored record by exact command, then compare complete text including trailing whitespace. Use an actual PTY as a positive control for terminal behavior and a held-open pipe to verify an explicit source completes independently of stdin. [CLI capture experiment](../experiments/023-cli-piped-capture.md)

## 024. Separate the persisted baseline from local editor proposals

The version rail changes the visible prompt before Save, so that local object cannot establish the transaction's expected state. Compare authored data against the baseline captured with the draft. Independently test equal timestamps with different fields, incidental usage, a missing record, and competing guarded requests. After a lost response, verify persisted version count and runtime delivery count. Inspect the visual state as well as the error text because the first candidate displayed a success marker with the correct rejection message. [Guarded Save experiment](../experiments/024-guarded-editor-save.md)

## 025. Verify recovery and focused content in the actual viewport

The first accepted-logic draft candidate showed the conflict control in the DOM,
but a scrolled editor hid it. Making it sticky exposed a different compact failure
where the banner covered a still-focused field. Confirm bounding rectangles for
both controls and the focused input, retained data, and keyboard activation at
representative widths. Focus identity alone misses visual obstruction. Also
exercise rail changes across incidental refresh and a subsequent second edit.
[Draft experiment](../experiments/025-concurrent-editor-draft.md)

## 026. Verify product gates and artifact equivalence when removing work

Two orders produced identical artifacts and frozen product results with the
same eight gate kinds. They disagreed on wall-time direction. Count the
verified duplicate processes removed and use elapsed time diagnostically.
Rehash complete raw and prepared output trees and keep native journeys
separate from browser smoke. [Workflow experiment](../experiments/026-validation-workflow-reuse.md)

## 027. Separate renderer shortcuts from browser-native commands

Protocol key input is useful for observing host events, while browser-native
shortcut proof requires actual browser input and an independent command
counter. Exercise clearing and reassignment in a disposable profile. Preserve
startup observations and compare credential activity against a recorded
pre-interaction baseline. [Shortcut experiment](../experiments/027-shortcut-ownership.md)

## 028. Compare emitted bytes and the receiving command's stored result

Mocked stdout strings miss CLI framing. Use independent subprocess byte
comparison, a real redirected round trip, and a PTY with post-processing
disabled and a concurrent reader. Compare legacy controls in both modes.
For a newly recognized flag, test its position against mocked mutating
commands so parser changes cannot enable an unintended action.
[Print experiment](../experiments/028-cli-exact-output.md)

## 029. Test the editor when its saved record disappears

An atomic write rejection can coexist with total loss of the visible draft.
Delete the edited record in a second manager tab and verify both the exact local
fields and the authoritative library. Include a sole record, a new record and
a clean automatic fallback. Exercise Cancel and explicit discard, including
typing during the latest-read request. Restoring all fields to their former
values must still leave a detached draft visibly unsaved.
[Deleted draft experiment](../experiments/029-deleted-editor-draft.md)

## 030. Establish a stable reference before attributing trace costs

One fixed-order trace had 24.638 and 64.740 ms untraced neighbors in the same
100-row fixture. The registered variance gate stopped the larger trace. Retain
the raw result and treat attribution as unresolved. A future repeat should
preregister a balanced reference-sampling method and its uncertainty rule.
Warm Node search timings are separate from browser task and rendering costs.
[Trace observation](../experiments/030-sidebar-cost-attribution.md)

## 031. Verify file fidelity and the error the user can see

Successful CLI import can faithfully retain an incomplete backup. Compare the
download to authoritative saved data before testing reimport. Hold the read
to challenge which record and settings the file uses, and preflight fault
observers in the runtime's callback and Promise modes. Check recovery feedback
in the viewport after editing a lower field. A visible retry path needs more
than matching DOM text or a correctly colored offscreen indicator.
[Saved export experiment](../experiments/031-saved-browser-exports.md)

## 032. Measure repeated work and invalidate it with real edits

The calculation observer counted genuine comparison calls separately from
production browser timing. Equal comparisons of the same size provided a
repeated reference for the unrelated search task. Keep individual samples and
complete rows, since a median can conceal variation. Test invalidation through
an actual minor Save that retains the version ID and wait for both the form
and comparison to settle after a version action.
[Version comparison experiment](../experiments/032-unchanged-version-diff.md)

## 033. Distinguish creation, persistence and acknowledgement

Inspect the actual library and the composer before first Save, after durable
write and after the UI receives its reply. Hold an older refresh through a
newer save to challenge selection and displayed truth. Use separate controls
for transaction rejection, notification failure and transport uncertainty.
When a lifecycle changes intentionally, preserve the original fixture and
version the analogous journey. A newly saved record can still exercise the
prior remote-deletion guard. [First Save experiment](../experiments/033-first-save-creation.md)

## 034. Observe backup presence, download and recovery as separate actions

Check presence without fetching the saved payload. Hold an initial presence
reply through a newer storage event. Validate the exact downloaded bytes,
including legacy format and whitespace, and verify the read leaves the slot
and library intact. Use the existing import review to prove recovery. Look for
an actionable alert in the viewport through its role, including when the
download action disappears during a read.
[Pre-import backup experiment](../experiments/034-pre-import-backup-access.md)

## 035. Test deletion wording against exact state

Observe the action label, native confirmation and actual saved state separately.
Check an edited form and a staged new draft, cancellation and reload, each
stored version, settings and the raw recovery file. Wording can change while
the observed mutation checks pass on both builds. Keep those counts distinct
from estimates of how often people understand or use the action.
[Library deletion experiment](../experiments/035-library-delete-scope.md)

## 036. Measure confirmation scope and late completion separately

Freeze the saved state already available for review when confirmation opens.
Hold the mutation before dispatch and change that state independently. Then
hold its reply after a verified durable commit and start or edit a local draft.
These boundaries distinguish stale approval from late cleanup ownership. Capture
the exact draft fields and the originating editor, because the same record ID
can still have new unsaved text. For a lost reply, save another record after the
first commit and count destructive requests. Checking an empty library alone
can miss a second destructive write. Verify committed failure and unconfirmed
outcome feedback as distinct rendered statements.
[Guarded library deletion experiment](../experiments/036-bulk-delete-ownership.md)

## 037. Settle native scrolling before measuring a layout

Measure controls against the editor pane and the viewport. Record a content
width reference using the actual title typography. Verify real typing, pointer
hit tests and keyboard traversal independently. A late native End-key scroll
overtook the first vertical reveal, so the fixed evaluation captured an
offscreen title with intact value and caret. Preserve the first observation and
apply the same scroll settling step to baseline and candidate before the
unchanged reveal and thresholds. Review full feedback visually and retain
focused recovery controls. [Editor header experiment](../experiments/037-adaptive-editor-header.md)

## 038. Verify the native selection before accepting a retrieval result

An absent cue establishes that the real picker received the input. Then measure
the visible row and actual output separately. Alias detail exposed the intended
owner while native Enter still chose a prefix decoy. Freeze an independent
competitive fixture, ordinary partial matches and rapid transitions into and
out of exact selection. When an older native accept action intermittently
produces no edit on both builds, capture both results. Require a visible
selected row before the same action and rerun the same checks in both builds.
Keep negative cues and separately frozen positive controls distinct.
[Native alias experiment](../experiments/038-native-reuse-aliases.md)

## 039. Test who owns the next keystroke

After explicit New, verify title selection, full visibility, and the next
actual key. In a held reply, record the prompt identity, authored fields and
selection along with the active node. The same Changelog input can remain
focused while silently switching to a different prompt. Check that later
actions win even when the user returns to the original selection or text.
Wait for the selected editor's actual form to settle before capturing the
reference. Preserve the early mixed observation and apply the same readiness
step to both builds. [Guarded New experiment](../experiments/039-guarded-new-draft-focus.md)

## 040. Verify acknowledged changes under overlapping local writes

Observe the actual retained payload after every success receipt and after the
next writer settles. A successful save and clean editor can conceal a later
replacement of that edit. Allow a competing process to finish with a clear
busy receipt and zero writes, rather than waiting for a barrier it should
never reach. Retry explicitly after the owner settles. Canonicalize the
observer's target path so two names for one file reach the same barrier.
Hold a live owner, kill an isolated owner before and after commit, and compare
exact saved bytes and later recovery. Keep copy success separate from its
best-effort usage update. [File write experiment](../experiments/040-file-library-write-ownership.md)

## 041. Compare visible instructions with the operation a user can perform

Verify the saved setting, actual popup advice and editor behavior separately.
A newly opened popup can teach the factory trigger while the editor expects the
custom one. Include both a genuinely absent setting and supported legacy empty
data. Hold and fail the same native read in separate controls, then verify the
action that helps someone recover. Capture first-open geometry before clicks.
Keep visual observations that fail to reproduce and distinguish them from
product defects. Pair superseded historical controls without replacing their
raw observations. [Popup guidance experiment](../experiments/041-popup-configured-trigger.md)

## 042. Test compatible counters alongside their effect on retrieval

Exercise absent, zero and populated legacy fields through two real reuse
updates. Compare the exact counters even when a ranking cap hides the error,
and include a constructed ranking boundary where the difference matters.
Preserve actual output, authored fields and timestamps. A concurrent test that
captures both published owner markers must also verify both owners remain
alive through the decision. When one exits first, preserve the valid
serialized outcome and separately measure the intended both-live case on
both builds. [File reuse counter experiment](../experiments/042-file-reuse-counter-parity.md)

## 043. Measure which saved record an edit belongs to

The same displayed text and a clean native editor can represent different
libraries, records or default versions. Exercise real Undo separately from
explicit reload, and check exact text and authoring identity after each.
Capture library file existence as well as bytes when a rejected operation
could initialize an absent file. Keep a first rejected proposal reproducible
so the failure can inform future designs. When native testing stops during an
experiment, retain the unrun gate and use offline evidence for the specific
contract it can verify. Choose the next experiment with the available
surfaces in mind. [Native stale Save experiment](../experiments/043-stale-native-prompt-save.md)

## 045. Test plausible path aliases in both directions

A single file can be reached through different spellings, and two spellings
that look alike after lexical normalization can reach different files. Send
the raw CLI argument, verify its physical target, and check full bytes and
continued reuse after rejection. Include first-use cases, where a read can
initialize a missing library before the output is checked. Preserve distinct
overwrite and stdout controls. [CLI export experiment](../experiments/045-cli-export-destination.md)

## 046. Verify recovery after the process exits

Use a non-graphical external editor and a process-completion marker to hold
the actually delivered draft across a second CLI write. On rejection, verify
the advertised path, exact bytes, visibility of the saved state and privacy
of the recovery location after the product exits. Record evaluator cleanup
separately. Force a failure of subsequent recovery writes to verify whether
the original document remains available. Preserve a small provenance record
for large raw outputs so ledger recovery can validate the evidence cheaply.
[External-editor experiment](../experiments/046-stale-cli-editor-save.md)

## 047. Check whether an observational action initializes state

Test a dry run before a storage path exists, including absent parents and
hidden ownership directories. Pair the result with deliberate apply on an
equivalent initial library. Verify both exact filesystem state and summary
accuracy. Keep seedless, corrupt-existing and existing-library controls so an
empty preview cannot stand in for correct planning. [Import preview experiment](../experiments/047-read-only-import-preview.md)

## 048. Bind confirmation to what the person was shown

Capture the actual terminal question before changing its target. Compare a
new authored version, a replacement that reuses the same ID, and an alias
that resolves to a different prompt after confirmation opens. Verify zero
saved writes and exact current state when the old answer is declined.
Keep a fresh explicit confirmation and ordinary bypass controls. Write
synthetic answers only to the owned pseudoterminal descriptor. [Terminal confirmation experiment](../experiments/048-cli-delete-confirmation-ownership.md)

## 049. Separate saving from temporary-document cleanup

Compare failure after external authoring and known commit followed by cleanup
failure. Preserve complete original draft bytes for the first and a truthful
success receipt for the second. Verify that an explicit recovery actually saves
the intended document while the protected owner stays intact. [Add draft experiment](../experiments/049-rejected-cli-add-draft-recovery.md)

## 050. Treat evaluation efficiency as a compatibility experiment

Measure healthy history separately from injected invalid evidence. Freeze
the exact old ledger and checker, isolate Git refs and index state, then
alternate baseline and candidate in a quiet timing window. Verify binary
content, every repeated checksum, child failure and batch splitting.
Record memory as well as wall time so fewer subprocesses do not obscure the
capture cost. Keep all mutable ledger paths under their existing validation.
[Ledger verification experiment](../experiments/050-batched-ledger-verification.md)

## 051. Test the state a diagnosis describes

Compare diagnostic output against the filesystem before and after the command.
Repeat the call to detect changes that an initial existence flag conceals.
Test explicit configuration precedence and check the exact machine-readable
fields. Run deliberate initialization separately. Preserve evidence when a
suspected error-reporting problem is disproved. [Storage diagnosis experiment](../experiments/051-read-only-cli-doctor.md)

## 052. Separate command readiness from the outcome of executing it

Use a controlled executable search and an owned file recorder for copy.
Regress absent and unusable candidates, search order, symlink traversal and a
real failure receipt after launch. Keep an earlier composite oracle with its
original outcome when one deliberately changed field makes it fail. Audit
the other exact fields and use an independent holdout for the prior storage
contract. [Clipboard readiness experiment](../experiments/052-cli-clipboard-tool-readiness.md)

## 053. Observe both ends of a new pipe

Capture the producer and consumer statuses separately and verify the exact
backup, destination contents and absence of an intermediate file. Hold an
input pipe open to prove conflicting source and mode checks run before EOF.
Keep a literal-filename control when adding stream syntax. In a malformed
input probe, inspect diagnostic output for synthetic input snippets before
accepting the new route. [Stdin transfer experiment](../experiments/053-cli-backup-stdin-transfer.md)

## 054. Distinguish omitted input from an explicit empty value

Compare the full persisted record and filesystem entries after an edit with
no authored fields. Keep explicit empty strings, modifier-only requests,
exact aliases and absent-library behavior distinct in the fixtures. Preserve
the existing error receipt for unknown exact targets and the version result
for actual edits. [Empty edit experiment](../experiments/054-cli-edit-without-changes.md)

## 055. Observe visibility and readiness at the interaction boundary

Check the DOM attribute, rendered geometry, hit target and browser
accessibility tree together. Verify that the same control becomes
available in its real workflow. State the exact application readiness
condition before keyboard checks. Preserve early observations separately
when a wait based on wall-clock time confounds the comparison.
[Palette visibility experiment](../experiments/055-palette-hidden-controls.md)

## 056. Compare recorded ownership to actual editor state

An identity guard can pass while a focusout timer still waits or a host
changes text or selection without dispatching input. Freeze those changes
and release the response in the same browser task. Count insertion
events and persisted usage separately. Preserve an unchanged pending
control and the initial passing suites when a new holdout forces revision.
[Pending insertion experiment](../experiments/056-pending-palette-insertion-ownership.md)

## 058. Verify which library a terminal command reaches

Use distinct, owned default and explicit targets with different records.
Inspect exact on-disk state and receipts for both. Watch the real read
boundary so an unchanged file cannot conceal a fallback read. Keep a
private stdin pipe open to verify early validation, and pair it with a
legitimate import that reads the same pipe. Test repeated option priority
and the path syntax that stays supported.
[CLI library targeting experiment](../experiments/058-cli-library-target-validation.md)

## 057. Pair a feedback message with its real action

Hold initial, retry and refresh replies separately. A genuine retry
control should preserve the draft until the advertised action completes.
Check cached settings after failure and verify the later deliberate input
separately. Compare actual narrow screenshots and text element width
before accepting a status that passes DOM and accessibility checks.
[Palette status experiment](../experiments/057-palette-load-status.md)

## 059. Review event observers across internal and host actions

Separate events from the focused editor and another control. Count a
beforeinput notification separately from the setter and actual input.
Check that a temporary node used by clipboard restoration cannot be
interpreted as a user-selected editor. Keep the existing controlled
fallback tests unchanged when a new guard passes its direct trials.
[Readonly insertion experiment](../experiments/059-readonly-browser-insertion.md)

## 060. Check the body that a success receipt claims to save

Use exact saved bytes and version history alongside terminal output.
Separate omitted, malformed and explicitly empty source arguments. Pair
private input and editor observers with successful cases that use those
same boundaries. Verify malformed cases fail before those calls and
keep the parser's supported literal and repeated argument forms.
[CLI body source experiment](../experiments/060-cli-content-source-validation.md)

## 061. Compare confirmed settings at their effective meaning

After a controlled settings reply, compare action ownership and actual
host effects. Record whether a key was already consumed before the
reply. Add an existing equivalent stored representation before
acceptance. A raw string comparison can retire a legitimate command even
when the parser retains the same trigger.
[Confirmed trigger experiment](../experiments/061-confirmed-palette-trigger.md)

## 062. Calibrate both timing stability and trace coverage

Check exact inputs and complete rows before interpreting elapsed time.
Keep in-page input, DOM completion, frame opportunities and outer
automation separate. Preserve absolute and relative variance and
name-level unknown trace events. Offline arithmetic can verify that
durations add up while the actual browser still leaves important work
unclassified. A stopped calibration protects later conclusions.
[Manager trace calibration](../experiments/062-manager-reveal-trace-calibration.md)

## 063. Keep native defaults and first-use discovery separate

Test real headless Enter and Tab effects before settings confirmation.
Verify confirmed settings with a held list separately. Hold a late
response across a superseding request. Run cold typing through actual
browser key events to catch a lost first offer. Preserve original
observers and freeze the expected differences where deliberately changing
an earlier provisional behavior.
[Startup keyboard experiment](../experiments/063-startup-keyboard-authority.md)

## 064. Check modal feedback after the action scrolls

The fixed import comparison found the guidance in rendered page text
while the open dialog hid it. The first revision exposed it in the
dialog's accessibility tree, but Replace still left it above the viewport
after the real confirmation input scrolled. Preserve both trials. Check
feedback ownership, viewport geometry and hit testing after each actual
mode-specific action. Check keyboard recovery after a repeated rejection.
[Import settings experiment](../experiments/064-backup-settings-preflight.md)

Give each concurrent evaluator a separate surface-specific evidence path
before creating or freezing fixtures. If writers overlap, recover and
compare the original committed fixture bytes before running either suite.

## 065. Check keyboard authority after the side effect is blocked

The first insertion guard preserved text and stopped implicit copy. Its
stale palette still consumed Enter and the next Tab. Independently check
the first real host key and its native continuation as well as zero writes.
Install the observer before the application capture listener and record
cancellation after dispatch, since a later observer can miss a canceled
event entirely. Keep the original mutation results and the failed observer.
[Editor authority experiment](../experiments/065-contenteditable-authority.md)

## 066. Verify the cause and the boundary of a failure

An oversized evidence fixture's filename satisfied the initial resource
diagnostic predicate even though the checker gave a generic error. A
nonzero exit also appeared to verify a wrong digest when object recovery
had failed first. Keep the original outputs and exclude fixture names
from diagnosis checks. Verify the specific phase and checksum boundary.
For a timeout, inspect observed child closure and elapsed time together
with the stated duration. Keep regular cost measurements in a dedicated
matched window. [Ledger evidence experiment](../experiments/066-ledger-evidence-size.md)

## 067. Check node structure as well as editable text

A command can cover a locked wrapper whose child text is writable.
Compare node identity, connectivity and exact HTML alongside text and
saved usage. Pair a crossing range with a direct edit inside the
re-enabled child. Separate native and extension input events because two
notifications can describe one write. Read case-level scores before
integrating. Observer process completion alone does not prove a gate
passed. Preserve a failed concurrent sample and run an unchanged paired
check before attributing the difference. [Locked regions](../experiments/067-locked-editor-islands.md)

## 068. Measure a partial native write before blaming fallback

A field can accept the exact value and then fail an unavailable selection
operation. Capture the proposed input, actual native setter, selection
capability and error in order. Compare field bytes, input events and the
following host key with usage and clipboard attempts. Use the same body
in a supported field to distinguish an unsupported control from an
invalid prompt value. [Email input experiment](../experiments/068-email-insertion-capability.md)

## 069. Test the handoff between visible instructions and reuse

Separate the ability to finish from the availability of a direct cue.
An informed first journey successfully assembled a command from two
visible controls. The fixed fallback used confirmed settings and the
stored slash record. Label those sources separately. For the new cue,
lift the exact visible substring and type it directly into an owned
editor. Check saved content, usage, geometry and the exposed text.
Measure actual field width alongside viewport width. Inspect final entry
imports when reusing a pure helper across surfaces. The manager cue
initially pulled in a standalone parser asset even though it needed only
the established default. Rerun unchanged behavior against the reduced
package. [Saved command cue](../experiments/069-first-capture-reuse.md)

## 070. Evaluate visible recovery and continued navigation

Prepare the intended interaction state before pressing a conditional
control. Verify an Ask choice is open before selecting Copy. Keep the
first observer fault and run the paired fixture after correction. Check
the lexical predicate against captured text before attributing a mismatch
to the interface. A DOM string can pass a semantic check while a narrow
layout clips it. Record client width and text run width for the title and
recovery hint, and verify the next real Tab. [Single-line insertion](../experiments/070-single-line-prompt-compatibility.md)

## Batch exact archive source comparisons

Repeated product release verification was starting one Git process per selected source file. A bounded trial paired that method with a single Git blob batch over the same 136 inputs from the accepted O106 archive. All six timed comparisons returned the same byte-equality result and manifest fingerprint. Median wall time changed from 625.0 ms to 30.6 ms, a 95.10% reduction in this paired run. A changed byte at the same length and a missing object failed the negative controls. [Paired timings](archive-input-batch-v1.json)

The reusable checker requires the exact commit, filters regular selected Git blobs, checks each returned header and byte boundary, and compares the actual files byte for byte. It caps Git output at 16 MiB in one batch. Larger selections need a separately bounded grouping or the existing per-file comparison. Keep release package membership, executable identity and built output checks alongside this source proof. [Source verification utility](../evaluations/v1/verify-archive-inputs.mjs)

## Measure the visible text rather than its line-end whitespace

Wrapped backup alerts produced separate Range rectangles for trailing whitespace. The initial observer counted a hit outside each scroll clip as hidden text even where all text-bearing samples and the screenshot remained readable. A prospective method kept complete literal text and original geometry, then enumerated each non-whitespace run from the DOM text nodes. Real neutral browser controls changed the whitespace-only result from fail to pass and still rejected clipped letters and an overlay. On the same package, all four short fixtures and the long holdout passed the calibrated checks. The earlier scores remain available.

Check full diagnostic expectations against the parser's public branch as well as its detail generator. The first long holdout omitted the unchanged conflict introduction even though it predicted every detail. Verify the exact source prefix and use a distinguishable earlier recovery fixture to detect a replacement. A successful process exit confirms completion and containment only. Score each outcome separately. [Calibration and original receipts](../evaluations/visible-pre-preview-backup-feedback-v1/measurement-calibration.md) · [Actual neutral controls](../evaluations/visible-pre-preview-backup-feedback-v1/neutral-v2-first/raw.json)
