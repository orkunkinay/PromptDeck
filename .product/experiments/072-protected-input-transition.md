# 072. Recheck credential classification before native insertion

Accepted as `bf16a6c` with focused regression tests in `90155f3`.

## Evidence and hypothesis

In synthetic Chromium discovery, a host reclassified the same ready text field as a password or one-time-code input inside `beforeinput`. The host left its value alone. PromptDeck then set the value, emitted input and change, and requested usage recording. Initially protected inputs and the ordinary insertion control behaved as expected. These observations concern owned dummy fields and do not estimate how often websites change classification during insertion. [Discovery](../evaluations/credential-transition-discovery-v1/)

Reapply the existing credential classification at the synchronous native insertion boundaries. If the field becomes protected during focus or the host's proposed-edit handler, the direct attempt should finish as stale, preserve the host's value and selection, and avoid fallback. Existing initially protected and ordinary fields should behave as before.

## Challenge and validation

Use the established password and autocomplete policy and stale insertion path. Check after focus and after the proposed edit, before further protected value or selection access. Preserve a host's own synchronous handler writes and honor its veto. Leave credential detection, storage and permissions unchanged.

Freeze cases for password and one-time-code reclassification during a permitted `beforeinput`, an explicitly canceled handler with its own host edit, initial protected controls and ordinary permitted insertion. Require no extension setter, selection call, input/change, usage or implicit copy after the transition. A real follow-up Tab should retain host behavior. Where focus can be triggered through the actual interface, verify the same boundary before the edit proposal starts. The independent comparison should seek actual MV3 usage and include an unchanged normal insertion case. Controlled clipboard, email, multiline and editor veto paths remain regression guards. Use only isolated headless Chromium and dummy local controls.

An attempt passes only when ordinary behavior still records exactly one actual use and protected attempts have no production edit or copy effects. Preserve inconclusive fixtures and exact before/after builds. The proposed source change is reversible through its scoped commit.

## Separate pending-copy validation

Before implementation, a second discovery found both credential transitions during an already initiated explicit copy. After the authorized local copy resolved, the product read and cleared the same newly protected input. Reapply the same existing predicate before any post-copy host read or trigger cleanup. Keep the already dispatched explicit copy request, avoid any later protected value or selection access, leave the draft exact and suppress stale usage. The separate ordinary-copy control must preserve exact clipboard transport and existing compatible command cleanup and usage. Score this boundary separately from the direct insertion cases. [Pending-copy discovery](../evaluations/pending-copy-credential-discovery-v1/)

## Results and decision

The final adapter checks credential classification before native reads, after focus and after the host's proposed edit. A field that gains protection follows the existing stale path before further native edits or implicit clipboard fallback. The existing palette closes and the next ordinary Tab reaches the host. A host handler that canceled the proposal keeps its own value and selection. After a pending explicit copy, the same predicate stops late value reads and cleanup of the protected field. The already-started local copy resolves once. Existing ordinary direct insertion and deliberate copy each record one use.

The fixed comparison improves from 3/6 and 34/48 to 6/6 and 48/48 after calibrating the trusted-key observer. The original 2/6 and 32/48 raw record remains. It observed Enter on the field behind the product's capturing listener, so an ordinary consumed Enter could appear missing. The independent actual MV3 comparison improves from 1/3 and 39/60 to 3/3 and 60/60, including a real Ask button followed by natural editor refocus. The separate pending-copy comparison improves from 1/3 and 19/27 to 3/3 and 27/27. Both protected pending cases finish with zero later getter, setter, edit and usage effects. [Fixed comparison](../evaluations/credential-transition-v1/fixed/) · [Independent direct review](../evaluations/protected-input-transition-v1/independent/independent-review.md) · [Separate pending copy](../evaluations/pending-copy-credential-v1/)

The first candidate also changed a legacy clipboard refocus path outside the registered transitions. The independent review surfaced this scope addition. The narrowed candidate restores the existing refocus behavior and passes all three unchanged comparisons. Root types, 268 unit tests, 10 scoped headless smoke cases and the guarded clipboard, credential, readonly, email, multiline and veto regressions pass. Eight optional IndexedDB cases are skipped. The accepted and reviewed distributions are byte exact at the same package validation stage. The initial archive comparison exposed the expected removal of four development assets by the existing package validator. [Integrated receipt](../evaluations/credential-transition-v1/integrated-verification.json)

All classification changes and clipboard outcomes were synthetic. The approved cases cover focus, the direct edit proposal and asynchronous copy completion on the same owned field. A classification change inside a subsequent explicit-copy cleanup proposal remains a separate source question. Real site incidence, human timing and native editor behavior were unmeasured. Dollar and token costs were unavailable.

## Evaluation method update

Compare exact production directories at the same packaging stage. The initial archive comparison listed four extra files and no executable changes. The existing package validator removed exactly those development assets. The resulting full directory comparison is byte exact. Record the stage and preserve the initial result so a packaging effect does not look like source drift. The benchmark development skill records this check.
