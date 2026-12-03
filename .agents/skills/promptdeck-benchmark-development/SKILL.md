---
name: promptdeck-benchmark-development
description: Develop versioned PromptDeck product benchmarks, fixtures, holdouts, and reproducible measurements.
---

Read the current suite in [.product/evaluations/v1](../../../.product/evaluations/v1). Define the construct each metric measures, its expected range, measurement method, and known blind spots. Preserve existing fixed holdouts and success criteria when testing product changes.

Use deterministic datasets, controlled clocks where needed, isolated stores, and recorded revisions. Measure actual interface outcomes alongside component checks. Track completion, ranking, interactions, responsiveness, errors, CPU or memory where available. Mark unavailable measurements explicitly. Separate warm-up, repeated samples, machine time, and human time.

Example — Measure successful target retrieval at 10, 1,000, and 10,000 prompts while verifying that duplicate titles and variants remain distinguishable.

Treat a suite change as an evaluation experiment with an independent comparison against the prior version. Keep old results and explain added coverage. Avoid tuning fixtures to the proposed implementation or removing difficult cases after a failure.

Repository lesson — The existing smoke suite tests insertion and editor boundaries, while product benchmarks also need manager creation, backup recovery, retrieval quality, and scale.

Review lesson — A search case that specifies both result count and first result must assert both. Introduce an intentionally wrong rank with the right count when checking the evaluator itself. Use a history-bearing fixture for zero-result CLI checks so a fresh library cannot hide a preference-boost regression.

When an experiment guards a side effect, add a positive control that reaches the same observer. On a palette miss, verify that Enter leaves the draft intact and the host submit count stays zero. Then dismiss the palette, press Enter and verify that the counter increments.

For transactional changes, force another operation between preview and write. Observe persisted state after rejection, confirmation and transport loss. Test failures before and after the commit separately because a lost response can follow a successful write.

For latency gates, preserve the result count and test fresh and warmed workloads. Record the actual input value delivered by the browser when it differs from a DOM assignment or a simulated environment.

For capture and import, inspect exact persisted IDs and output. A successful receipt, a fuzzy lookup or an unchanged visible field can conceal a missing write. Include a failed-input control and an actual successful write so the data observer is verified.

For native editor probes, record the observed view identity, document, pane and edit result at the action boundary. An API that opens a split may preserve earlier focus, and a successful edit reply may leave a read-only document unchanged.

For CLI output contracts, capture actual subprocess bytes and verify a receiving command's stored result. Compare pipes and a private PTY with post-processing disabled. Drain the PTY concurrently. Mocked stdout and shell substitutions can hide newline differences.

For file destination guards, compare the actual argument and filesystem identity. Include a differently spelled alias of the active file and a similar spelling that resolves to a legitimate separate output. Record absence, link identity and exact bytes on both sides of the operation. Use a first-use fixture to catch initialization before rejection.

Before using an instrumented performance trace for attribution, preregister a reference-sampling and stopping rule. Short fixed-order reference pairs can drift enough to block larger measurements. Preserve stopped runs and report warmed compute separately from browser costs.

Use diagnostics that prove the intended failure boundary. Exclude the fixture pathname when matching an error's explanation. A filename can accidentally satisfy a size-limit predicate, and a missing object can produce a nonzero exit before a checksum is ever compared.

Preflight the actual typed draft before scoring browser workflows that depend on a trigger boundary. A DOM fixture's trailing space may disappear on the first native key. Record that text, native input notifications, extension notifications and saved usage separately. Use a persistent delimiter that the tested grammar already supports.

Keep each reviewed build in its own directory. Pin the expected revision and asset hashes when releasing that build, and compare the actual hashes before running. Deriving the expected hash from a shared build directory at launch missed one rebuild between sequential evaluations. Preserve mixed-build records as observer faults and exclude their scores. [Trigger comparison](../../../.product/evaluations/trigger-typing-v1/candidate-validation.md)

Compare full distributions at the same packaging stage. The package validator removes documentation media and other development files. Record executable hashes before diagnosing a directory mismatch and run the same validation on both owned artifacts. [Credential integration receipt](../../../.product/evaluations/credential-transition-v1/integrated-verification.json)

Check every generated entry point before a combined interface run. A source archive can contain the browser build but lack the separate terminal bundle. If a historical byte oracle intentionally changes, keep its original scores. Freeze a separate comparator that allows only the intended serialization change, then verify it rejects an altered body, missing download or unrelated failed check. [Markdown compatibility](../../../.product/evaluations/markdown-export-metadata-v1/)

When scoring a restored asynchronous read, observe a delivered real receipt and a bounded paint boundary. A fixed wait can capture an old UI even when the later refresh works. Preserve the first raw receipt, calibrate the observer before the candidate, and keep the original predicates. Wait for completion based on the operation, independently of the desired value. [Acknowledgement baseline](../../../.product/evaluations/settings-acknowledgement-v1/fixed/)

Verify the persisted representation of a reused fixture before collecting timing. Record the actual selected identity and field values before asserting the setup match, including on timeout. A delayed result, a clipped title and a wrong active record need different fixes. The same 30-character normalization had already affected a manager test before it recurred in the large-library timing setup. [Title fixture lesson](../../../.product/evaluations/editor-header-discovery-v1/observer-errors.json) · [Timing audit](../../../.product/evaluations/manager-task-starvation-v1/selection-first/independent-review.md)

For generated runtime seed messages, exercise the pinned actual handler with inert persistence before opening a browser. Require the old invalid payload and individually malformed controls to reject without a delegate, then check the corrected payload reaches the recorder exactly once. Separately verify the exact normalized records and selected editor through the actual interface. [Manager fixture preflight](../../../.product/evaluations/manager-fixture-preflight-v1/)

Read the actual fixture and provenance files at their resolved paths after moving an observer. Syntax checks did not catch a stale relative path. Obtain release revisions directly from Git and verify the object before running. A mistyped revision required an independent comparison of the full rebuilt package before its immutable results could be attributed. [Sidebar provenance check](../../../.product/evaluations/saved-draft-sidebar-protection-v1/candidate-provenance-correction.md)

When an intentional confirmation changes the action needed to reach an older holdout, preserve the first observer and its result. Freeze a separate matched interaction before rerunning either build. Limit responses to the exact question and expected phase, record counts and unknown questions, and retain the original outcome predicates. For error-state checks, observe the owned values and truthful error when the interface gives that message precedence over its normal status. [New consent and status evidence](../../../.product/evaluations/dirty-saved-new-protection-v1/)

When a controlled wait can throw into the same product error handler as the expected refusal, verify the native return after release and an independently observable subsequent effect. Require both before attributing a matching message to the intended branch. Exercise observer timeouts and output-cap failure separately from live product behavior. [File liveness diagnostic](../../../.product/evaluations/file-ownership-liveness-v1/independent-review.md)

Record selection, commit and durable readback separately for browser choice controls. A trusted keydown can leave the value unchanged, while direct option selection can set it through synthetic input and change events. When one verified preference can identify a stale snapshot, omit extra preference changes from the causal comparison. [Import observer stop](../../../.product/evaluations/settings-free-import-discovery-v1/independent-first-review.md)

Preflight the stored fixture shape independently from its public representation. For a complete IndexedDB record, derive known index fields from the Git-matched storage contract and keep every field in the equality check. Verify the scorer rejects a changed index and an unknown extra field. [Stored record comparison](../../../.product/evaluations/prompt-only-merge-settings-v1/independent/persisted-scorer-v2.md)

For a persistent status, check exact exposed role, text, multiplicity and the same node across the states observed. Keep the fetch count and displayed cap separate. A fixture with eight records exposed a misleading all-record diagnostic for a six-row popup. Pure negative controls should reject duplicate status and missing AX role before a browser run. [Popup status holdouts](../../../.product/evaluations/popup-recent-status-v1/independent/candidate-review.md)

When comparing native stored records, capture own-key presence while reading them. JSON receipts omit own fields whose value is undefined, even when native structured serialization preserves them. Derive the expected keys from the exact write's source and authority. Test omission, wrong values and unexpected undefined keys. [Title lifecycle comparison](../../../.product/evaluations/restored-title-preservation-v1/independent/calibration-v2/) · [Structured serialization](https://html.spec.whatwg.org/multipage/structured-data.html#structuredserializeinternal)

Score precise validator refusals before counting invalid-input controls. An unrelated stale-snapshot error can preserve data and hide a weakened validator. Record the actual request, validator reply and complete saved state. A definite refusal can complete a valid baseline observation even when its later editing branch is unavailable. [Guarded restore and Save](../../../.product/evaluations/restore-history-with-absent-annotations-v1/independent/)

Publish the exact owned profile path before headless launch. Verify process quiescence, context closure where assigned, directory absence and the outer deadline before accepting a run. A timed-out launch wrote files after the runner reported removal. Preserve that first receipt, freeze a separate containment method and use a neutral package startup to validate it before any new product observation. [Launch and cleanup calibration](../../../.product/evaluations/restore-history-with-absent-annotations-v1/independent/containment-calibration.md)

For a post-commit injected fault, check when the packaged dependency binds native methods before choosing the probe. Dexie held a bound transaction method, so a later prototype wrapper missed actual mutations. Observe the native transaction through the store operations and await its trusted completion before injecting the fault. Preserve original missed-hook and early-listener receipts. [Late import outcomes](../../../.product/evaluations/effective-backup-write-validation-v1/late-outcomes/README.md)

For large-library setup, compare ordered and canonical fingerprints in bounded record chunks, including native own-field presence and known derived indexes. Keep compact runtime receipts and the full selected record. Capture actual editor values before expected-value gates and retain them on failure. Perform fixture generation, seeding and full-record checks outside the timed interaction. [Large-library setup](../../../.product/evaluations/large-library-selection-preflight-v1/)

Report the observed phase, comparison completeness, process identity, cleanup, elapsed deadline and exit code as separate facts. An intentional qualification stop can have verified ownership and cleanup inside the deadline. Missing downstream actions supply no measured failures for those actions. Keep the original decision gate and compare revised reporting against a first-stop receipt and controls that vary resource failures and sequence completeness independently. [Stopped timing comparison](../../../.product/evaluations/manager-task-starvation-v2/independent-review.md)

For a browser leave warning, calibrate both decisions through the same navigation API in a separate document with a known handler and trusted sticky activation. Pair the typed dialog and handling receipt with Chromium's decision and the exact top-frame loader. A reload waiter can time out after successful dismissal. Require the same document and draft after Stay, and a new reload document with deliberate target reselection after Leave. Scope Save feedback to the active editor and require exact acknowledged write and version readback. After seeding, verify the actual ready editor as well as the stored records. [Calibrated dialog](../../../.product/evaluations/manager-reload-protection-v2/independent-review.md) · [Calibrated setup](../../../.product/evaluations/manager-reload-protection-v1/independent/setup-calibration.md)

For a qualified CLI edit, first exercise the exact reuse reads that distinguish the historical, variant and default bodies. Score the complete stored owner and version after mutation, including a unique literal owner beside the reusable base. A successful receipt can describe an unintended record. Preserve raw binary file and stream evidence alongside parsed record comparisons. [Complete edit-target observation](../../../.product/evaluations/cli-edit-complete-target-discovery-v1/independent-review.md)

For a CLI refusal that can enter an editor or initialize a new store, observe the editor invocation marker and the absent library path independently of the exit and message. Match with one valid first-use write and one held, privately scripted editor. For the held case, verify the concurrent authoritative write and the exact retained draft separately. Have an external owner record process-group quiescence and exact scope cleanup before treating the trial as contained. [CLI edit holdouts](../../../.product/evaluations/cli-exact-edit-target-v1/independent/)

Match setup controls to the released viewport after each navigation. Record the exact chooser input, its owner frame and URL, and main-document identity across the interaction. An element handle can evaluate in a different realm from a page-script variable. File reading alone cannot establish a terminal import result. Observe the actual refusal or named preview and record rendered copy, viewport clipping and accessibility exposure separately. [Own-backup discovery](../../../.product/evaluations/empty-own-backup-v1/)

For a visible error after a write, follow the shared transport helper through retry defaults. A proved native commit, deliberately withheld acknowledgment, error consumed by the caller and attempted dispatch count are separate observations. Keep a normal-retry control. Sample actual hit ownership for each text line and inspect the screenshot before asserting viewport visibility. A fixed descendant may escape an intervening overflow clip. [Settings restoration holdout](../../../.product/evaluations/settings-only-backup-restore-v1/transport/)
