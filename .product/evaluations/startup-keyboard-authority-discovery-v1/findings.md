# Startup host keyboard discovery

The single frozen run on exact accepted O61 revision 0b1cd03fb6bacf7c6b50772107e3e1b598e3f90f, content SHA 727697638a7f676e30e9e7f7eb930b39d606557b9b6256ba994fcd3176ca808a, completes all seven cases without observer faults, page errors or clipboard-route calls. This execution occurred after the explicit premeasurement-window release and all browser resources closed before the coordinator resumed other profiling work.

## Actual host defaults and lost effects

Host-only browser Enter changes exact text BEFORE\n;;maple\nAFTER to BEFORE\n;;maple\n\nAFTER and advances the caret from14 to15. Host-only Tab retains the text and moves DOM focus from draft to next. Both key receipts show defaultPrevented=false after all handlers.

With the matching list already returned but SETTINGS_GET still held, all four provisional cases prevent their real in-page browser key. Enter adds no newline and leaves caret14. Tab leaves DOM focus on draft rather than next. This happens both when the later settings confirm an alternate !? trigger and when they disable the current host. O61 then retires the palette safely with zero insertion and usage, but neither the original newline nor Tab focus movement occurs. No key is replayed by the observer or extension.

This demonstrates a distinct host-interaction effect beyond the earlier synthetic dispatch defaultPrevented trace. It does not prove accidental data submission, overwrite, frequency or real-user frustration. The effect is an omitted native edit/navigation action in a controlled configuration where the provisional trigger is subsequently invalidated or its host disabled.

## Legitimate pending action contrast

The default ;; settings reply can arrive while the library remains held. The same browser Enter is prevented and the exact draft stays unchanged until the list arrives. On release, the extension inserts BEFORE\nMAPLE EXACT Ω\nAFTER, caret20, focused draft, with exactly one outgoing usage request. This is the intended delayed action positive from O56. A broad rule to ignore keys until the entire library is loaded would lose this behavior.

Runtime settings reply and controller settings confirmation are different states here. The current loadData awaits Promise.all before assigning settings or refreshing the open command. Both partial-reply conditions therefore look like promptsLoaded=false to keyboard policy. The existing onKeydown consumes Enter/Tab whenever the palette is open, including provisional default commands during unknown settings. Confirmation can revoke ownership afterward, but cannot undo a browser default that was prevented earlier.

## Product judgment

A bounded prospective hypothesis can separate confirmed preference authority from library readiness. While initial preference authority is unknown, host defaults should not be appropriated solely by a provisional factory trigger. Once settings establish the actual trigger and enabled host, a legitimate pending-library action can retain existing delayed insertion semantics. Test alternate and disabled settings separately, keep exact host outcome positives, and preserve O56’s pending action and O57’s safe failure/retry behavior. No implementation choice or acceptance criterion is finalized by this discovery.

Failure policy deserves explicit challenge. Initial settings failure, saved default/empty effective-trigger equivalence, configured alternate readiness and discoverability of retry may conflict with simply gating all palette keys. A future experiment should state what constitutes authoritative settings and retain last-known confirmed settings across later failed refreshes. Automatic key replay would introduce a separate behavior and is unsupported by this evidence.

## Evidence limits and cleanup

The production content bundle is unmodified. Runtime callbacks are synthetic; no actual MV3 service worker or durable settings/usage store is exercised. Input key defaults are delivered through Playwright inside headless Chromium and show isTrusted=true there. They are browser-protocol events, not physical OS keyboard or desktop focus operations. Each context is fresh and in memory, with empty permissions and loopback-only network access. Clipboard methods reject, copy/cut are blocked, six preflight calls verify guards, and all later snapshots retain guard identities and zero calls.

Seven contexts, the headless browser and loopback server closed in awaited finally cleanup. No persistent user profile, native window or desktop input was used. All child resources are closed. There was no favorable-run selection, repeated probe, source modification or product candidate.
