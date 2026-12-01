# 007. Protect saved prompts when a backup preview becomes stale

## Preregistered hypothesis

An import preview can remain open while another manager saves work. If applying that preview compares its committed prompt snapshot with the current IndexedDB records inside the replacement write transaction, stale imports can stop before replacing saved prompts. Refreshing the preview for another explicit review then preserves the user's control over the changed import impact.

## Baseline and challenge

At `1095ab5`, the actual Chromium manager exported five seed prompts and opened their import preview in one tab. A second tab saved a sixth prompt. The first tab displayed that new prompt in its sidebar, then applied the earlier preview with Merge safely. The library returned to five prompts and the saved sixth prompt disappeared. The current React library updates independently of `pendingImport.plan.currentPrompts`. [Reproducer and observation](../evaluations/import-staleness-v1/)

Recomputing a plan before sending replacement data still leaves a read-to-write race. The comparison must run in the same Dexie transaction as the write. A silent automatic retry would also change the reviewed import impact. The uploaded backup should remain available, with an updated preview and another explicit Apply action.

The React prompt array may contain unsaved VersionRail changes. Fetch the library and settings through the existing runtime reads when creating or refreshing an import preview. Retain that committed prompt snapshot as the expected state for import application.

## Smallest experiment

Add an optional expected prompt snapshot to the existing replacement runtime request and repository method. Preserve existing callers that omit it. In the IndexedDB write transaction, read the current public prompt records, compare them with the expected records in stable ID order and reject a mismatch before clearing or writing prompts. Include all persisted public fields in the comparison. Internal `commandTokens` are excluded. A usage-only change can conservatively make the preview stale.

On a stale-result response, fetch the latest committed library and settings, rebuild the preview using the original uploaded backup, clear the replacement confirmation and show feedback that the library changed. Do not automatically apply or resubmit the refreshed plan. Preserve the import strategy only where its confirmation still requires explicit review.

Merge safely should leave current settings in place by omitting its settings write. Merge and update and Replace retain their explicit imported-settings policies. Prompt replacement and Chrome settings storage cannot share an IndexedDB transaction. This experiment protects prompt replacement atomically and preserves settings during Merge safely.

Keep the existing pre-import snapshot mechanism. It runs before the guarded replacement request and can refresh the auxiliary `promptdeck:last-pre-import-backup` value even if a subsequent concurrent prompt change causes the import transaction to reject. A stale rejection therefore promises no prompt or settings mutation. It does not promise that this auxiliary safety-copy key stays byte-for-byte identical. Do not label the snapshot and prompt/settings stores as a single atomic operation.

## Fixed acceptance criteria

- In the existing two-tab addition scenario, the first Apply keeps all six saved prompts, reports that the preview became stale and leaves a refreshed preview open. A second explicit Apply of Merge safely retains the sixth prompt and completes according to the refreshed plan.
- A saved content edit, deletion and usage-only update between preview and Apply each reject the expected prompt snapshot before any prompt replacement. Verify persisted content, IDs and usage metadata after rejection. No import success message appears for a rejected attempt.
- A direct guarded runtime request using a stale expected snapshot fails even when the UI has not yet received its storage invalidation. The guard and replacement execute inside one transaction. Concurrent guarded imports against the same initial snapshot permit at most one successful changing replacement.
- A fresh guarded request still applies the chosen import plan. An unguarded existing replacement caller retains its current contract. Empty libraries, duplicate titles and a synthetic 5,000-prompt library do not create false mismatches from record ordering alone.
- A stale Replace preview clears the existing `REPLACE` confirmation. Apply remains disabled until the user confirms again after the updated preview. Cancelling the refreshed preview leaves saved prompt data intact.
- A settings update from another manager between preview and Apply survives Merge safely. Settings remain unchanged after any stale prompt rejection. Merge and update and Replace retain their established settings selection after a fresh prompt replacement.
- Previewing while a local version-rail draft exists uses the committed library for the expected snapshot. The import does not treat an unsaved draft as persisted data or repeatedly reject solely because of that draft.
- Before a successful import, the existing safety copy contains the committed pre-import prompts and settings supplied to that snapshot operation. A stale rejection may update only that auxiliary copy under the existing ordering described above. Errors after prompt replacement accurately describe that prompts may already have changed.
- Targeted runtime and repository regression checks, typecheck, production build, package validation and the existing browser smoke suite pass. Independent review runs the two-tab journey and attempts a race at the guarded runtime boundary before acceptance.

## Validation and rollback

Use distinct baseline and candidate builds, fresh Chromium profiles and synthetic libraries. Keep the original baseline observation. Add fixed before/after cases for the registered freshness outcomes, recording persisted records and visible feedback separately. Use repository transaction tests for ordering and concurrency boundaries that UI timing cannot reliably force. Record the 5,000-prompt scan duration as an observation, with no speed claim from one run.

Revert the guarded-import implementation commit if the criteria fail. No account, network service, dependency, database migration or new background execution is required. Concurrent prompt saves after a successfully committed import remain ordinary later writes. Settings failure after prompt replacement and global unsaved-editor conflict handling remain separate boundaries to disclose.

## Results and decision

**Accepted after independent review.** The guarded replacement is implemented in `923097a`, followed by `a403aab` for strict ordering and explicit asynchronous outcome handling. The expected prompt snapshot is compared to the current public records inside the IndexedDB replacement transaction. A mismatch aborts before writes. A stale UI attempt refreshes the preview, clears replacement confirmation and requires another Apply. Merge safely leaves settings intact.

The original two-tab journey now retains all six prompts after the stale attempt and after the reviewed safe merge. Six UI acceptance cases passed. The identical native IndexedDB guard probe improved from 5/11 to 11/11, including two concurrent guarded imports with one changing winner. Independent review accepted 14 UI/runtime cases, four contract cases, two post-commit or uncertain-outcome cases and two transport mocks. The contract checks included unsaved rail drafts and 5,000 records. [Probes and recorded observations](../evaluations/import-staleness-v1/)

The source challenge found that locale comparison can tie distinct Unicode identifiers. The revision uses strict code-unit sorting. Import controls stay disabled while an Apply is pending, preventing cancellation from being reversed by a late stale response. A guarded replacement transport failure is never automatically replayed. If an outcome cannot be confirmed, the preview closes and asks the user to reload and review the library. A failed change notification after a committed replacement produces a distinct committed-import message. A settings failure after prompt replacement also discloses that the prompts were already imported.

Production build, typecheck, package policy, 169 tracked unit tests and 12 Chromium smoke tests passed in the isolated final archive. Four optional IndexedDB unit tests skipped. The native Chromium guard probe supplies separate real IndexedDB concurrency evidence.

## Learning and remaining boundaries

An import preview is a reviewed snapshot. Protect its assumptions at the transaction that writes the replacement, then show changed impact for another explicit decision. Test guards through the runtime boundary as well as the visible preview. A read-before-write check outside the transaction cannot establish that guarantee.

The existing safety copy can refresh before a stale transaction rejects. Prompt and settings stores still do not form one transaction. Merge and update and Replace intentionally retain their imported-settings policy. A later successful prompt save can occur after an import commits. These boundaries remain explicit, and the experiment supplies no real-user incidence or satisfaction measurement.
