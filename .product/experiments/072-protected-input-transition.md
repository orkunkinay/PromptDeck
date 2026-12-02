# 072. Recheck credential classification before native insertion

## Evidence and hypothesis

In synthetic Chromium discovery, a host reclassified the same ready text field as a password or one-time-code input inside `beforeinput`. The host left its value alone. PromptDeck then set the value, emitted input and change, and requested usage recording. Initially protected inputs and the ordinary insertion control behaved as expected. These observations concern owned dummy fields and do not estimate how often websites change classification during insertion. [Discovery](../evaluations/credential-transition-discovery-v1/)

Reapply the existing credential classification at the synchronous native insertion boundaries. If the field becomes protected during focus or the host's proposed-edit handler, the direct attempt should finish as stale, preserve the host's value and selection, and avoid fallback. Existing initially protected and ordinary fields should behave as before.

## Challenge and validation

Use the established password and autocomplete policy and stale insertion path. Check after focus and after the proposed edit, before further protected value or selection access. Preserve a host's own synchronous handler writes and honor its veto. Leave credential detection, storage and permissions unchanged.

Freeze cases for password and one-time-code reclassification during a permitted `beforeinput`, an explicitly canceled handler with its own host edit, initial protected controls and ordinary permitted insertion. Require no extension setter, selection call, input/change, usage or implicit copy after the transition. A real follow-up Tab should retain host behavior. Where focus can be triggered through the actual interface, verify the same boundary before the edit proposal starts. The independent comparison should seek actual MV3 usage and include an unchanged normal insertion case. Controlled clipboard, email, multiline and editor veto paths remain regression guards. Use only isolated headless Chromium and dummy local controls.

An attempt passes only when ordinary behavior still records exactly one actual use and protected attempts have no production edit or copy effects. Preserve inconclusive fixtures and exact before/after builds. The proposed source change is reversible through its scoped commit.

## Separate pending-copy validation

Before implementation, a second discovery found both credential transitions during an already initiated explicit copy. After the authorized local copy resolved, the product read and cleared the same newly protected input. Reapply the same existing predicate before any post-copy host read or trigger cleanup. Keep the already dispatched explicit copy request, avoid any later protected value or selection access, leave the draft exact and suppress stale usage. The separate ordinary-copy control must preserve exact clipboard transport and existing compatible command cleanup and usage. Score this boundary separately from the direct insertion cases. [Pending-copy discovery](../evaluations/pending-copy-credential-discovery-v1/)
