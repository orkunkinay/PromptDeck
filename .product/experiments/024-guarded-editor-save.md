# 024. Reject stale editor saves atomically

## Preregistered hypothesis

An editor Save must not overwrite authoring saved by another manager tab after that draft's persisted baseline. Carrying the original authoritative authoring snapshot to an atomic comparison inside the existing Dexie write transaction will reject that stale write with a specific visible explanation, preserving the remote record and version history exactly. Concurrent usage alone should neither reject the save nor be lost.

## Evidence and boundary

Frozen source `29efd16f40b51f52bdd03ce8665842d398f24444`, isolated Chromium extension, synthetic data. The first manager's actual Save was held before runtime delivery. A second manager actually saved a new title/body and v2. Releasing the first request replaced the remote title/body and remote v2 with the stale local v2. [Raw baseline and reproduction](../evaluations/guarded-editor-save-v1/).

Separate observation: a genuine same-record refresh currently replaces six unsaved local fields without a conflict notice. Nine existing passive acceptance controls pass. That draft-loss problem is deferred to experiment 025; this experiment must not claim draft preservation. Two combined research repeat attempts stopped on ambiguous selected-prompt capture; they are not counted as additional product failures. The isolated delayed-save proof completed successfully.

## Mechanism and ownership constraints

- Add an optional expected authoring baseline to the existing ordinary Save contract. Browser manager Save supplies it. Existing unguarded callers retain compatibility, with that limitation documented.
- Compare a stable authored-data projection against the current persisted record inside the same read/write transaction before creating versions or mutating storage. A timestamp-only comparison is insufficient: same-timestamp title/body/version/metadata changes must be detected.
- Exclude usageCount, useCount, lastUsedAt and hostUseStats from conflict comparison, and merge their current persisted values into a successful guarded save. Authoring equality must not depend on object key order. Define explicit treatment of non-authoring timestamps rather than relying on updatedAt as a revision token.
- App's `prompts` is not an authoritative baseline: VersionRail edits label/default/restore/delete by mutating that same list locally. Keep a separate persisted baseline established only by successful list/load or acknowledged save. Rail-local changes remain the proposed payload, not its expected persisted state.
- Capture expected state with the editor draft lineage and again with that Save request. Do not upgrade a dirty draft's expected state from an unrelated newer prop, a remote refresh, or a rail-local mutation. A completed own save can establish a new baseline; switching records must use the selected record's baseline.
- Runtime transport currently retries some uncertain messages. Guarded ordinary saves must not automatically replay after an uncertain delivery: the first attempt may already have committed. Show failure and require an explicit action after authoritative reconciliation.
- Keep the existing manager status surface. A specific stale-record rejection must be visible; do not silently resubmit, overwrite or merge authoring.

## Fixed success criteria

1. The delayed two-manager Save scenario rejects the stale first request. Remote record before/after rejection is deeply identical, including v2, version IDs, metadata and timestamps. No new version, partial write or mutation notification is produced by rejection. Visible feedback specifically explains that the saved prompt changed.
2. Same-timestamp external authoring changes reject; authoring-equivalent reordered object keys do not falsely conflict. A missing/deleted expected record rejects instead of resurrecting it.
3. A normal editor Save succeeds and persists through reload. A subsequent normal Save uses its acknowledged persisted baseline. VersionRail label/default/restore/delete changes remain saveable without self-conflict and preserve their existing intended results.
4. A concurrent usage-only update allows the guarded Save and preserves current usage counts, host stats and last-used value. A stale Save rejection also preserves usage exactly.
5. An uncertain transport failure causes exactly one guarded request, no automatic replay, and visible failure. Existing safe read retry and guarded replacement behavior remain unchanged.
6. Focused runtime/repository/editor tests, typecheck, package policy, production build, existing Chromium smoke and fixed passive-draft controls pass. Independent review exercises stale-write and positive controls before acceptance.

## Validation and decision

Start with the fixed delayed browser probe, then targeted atomic repository and runtime tests, then actual manager normal/rail/usage controls and relevant existing suites. Record exact revisions and raw outcomes. No acceptance is inferred from passing unit tests alone. Preserve baseline and failed candidates; do not change thresholds retrospectively. Root coordinates independent review and final decision.

Rollback is a scoped revert of guarded Save contract, baseline ownership and comparison. No migration or new storage format, mandatory service, dependency, account or telemetry is required. This preregistration changes no production source.

## Results and decision

**Accepted after a feedback correction.** Source `96531fb` introduced the atomic guard, persisted baseline ownership and no-replay behavior. Review found that the existing SaveState classifier displayed the two new rejection/uncertainty messages with a green check. Revision `17b999a12f532c427292125dc98c71478aa0460a` prefixes confirmed stale rejection with Save failed and classifies uncertainty as a warning. Both messages now use the existing red warning styling; the first candidate's successful data guard does not excuse its misleading visual outcome.

The fixed delayed-save scenario improves from 0/1 to 1/1. The rejected request leaves the entire remote record, including v2, unchanged. Six actual manager positive controls pass: normal Save, subsequent acknowledged Save, rail label, default, restore and delete. The existing passive suite passes 10/10 observations, including its explicitly documented genuine external-edit draft-loss boundary. That tenth observation is not evidence of draft preservation.

Independent review passes 8/8 boundary controls versus 3/8 baseline, four supplemental UI/transport controls and the fixed delayed-save scenario. It covers structural changes sharing a timestamp, deleted-record rejection, concurrent guarded writes with one winner, reordered nested keys, live usage preservation, rail operations and visible stale/uncertain warning styling. A real save with its reply deliberately lost produces one request and one durable version; no automatic replay occurs. Three rejected requests produce zero state-invalidation events after prior remote writes settle. [Raw evidence and reproduction](../evaluations/guarded-editor-save-v1/).

The exact integrated final revision passes 217 unit tests with six optional IndexedDB skips, all 12 existing Chromium smoke tests, browser and CLI build/package/typecheck checks. Frozen product results remain search 9/10, CLI 4/4 and browser 6/6, including the known search failure. Native Chromium review supplies transactional evidence absent from the skipped Node IndexedDB tests.

## Limits and learning

The guard protects manager ordinary Save requests that carry their persisted expectedPrompt. Other existing unguarded callers remain compatible and can still overwrite records. UpdatedAt is excluded as a non-authoring timestamp; structural data, rather than timestamp equality, decides conflict. Current usage fields are merged inside the guarded transaction. Local VersionRail changes do not become the expected persisted baseline.

This iteration deliberately retains the pre-existing behavior of replacing a dirty draft on a genuine external authoring refresh. Experiment 025 must solve that separately without silently upgrading a preserved draft's expected state. Uncertain transport feedback requests authoritative reload rather than automatic resubmission; a committed request may have lost only its acknowledgement. No real-user satisfaction, screen-reader or adoption inference follows from these synthetic results.

Process lesson: verify the visual status classifier as well as its text when introducing a new failure outcome. Keep real commit/lost-reply tests alongside denied-before-write tests, since only the former exposes duplicate side effects from uncertain replay.
