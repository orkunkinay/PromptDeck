# 076. Confirm settings independently before initial manager writes

Accepted as `8e145e9` after exact startup ordering, real Retry and preceding settings checks.

## Evidence and hypothesis

The manager receives a genuine settings response with custom `::`, Ask insertion, a disabled synthetic host, favorites and variable memory off. Its populated prompt reply is held separately. The settings controls remain enabled with the default values while that prompt response is pending. An actual Theme-only edit sends the defaults for the other fields and overwrites the already stored preferences. An ordinary Theme-only edit after both real reads preserves each preference. [Discovery and exact storage receipts](../evaluations/startup-settings-authority-discovery-v1/)

Adopt genuine settings as soon as their own read is confirmed. Enable settings edits from that confirmed value, without waiting for unrelated prompt rows. When settings themselves are unknown, prevent a default-derived save and keep the current recovery route. The step from a deliberate Theme edit to a real write should preserve the confirmed unrelated preferences.

## Challenge and validation

Use the existing settings store, Workspace card, load ordering and save queue. Keep both read boundaries and avoid trusting a default or a superseded response. Preserve settings responsiveness when settings are actually confirmed and the prompt library is still loading. A pending or rejected settings read must not produce writes. Once a real read confirms the settings, the controls should show them and permit the intended edit. No schema, dependency, new save control or general transaction guarantee is needed.

Freeze a settings-confirmed/real populated list held case and a normal loaded control. Use the actual Theme field and verify the exact worker requests, durable snapshot and all unrelated preferences, including the disabled synthetic host. Hold the settings reply separately in another case. Check that actual input cannot cause a write until confirmation and that one deliberate later edit preserves all fields. Independently challenge an unavailable initial settings read and the existing real Retry once possible. Keep O75 truthful library states, O71 settings typing, O74 recovery and actual later edits as regression guards. Use explicit isolated headless browsers, no real hosts or credentials, and no clipboard.

The injected ordering establishes the stored overwrite. Natural frequency, user cadence and arbitrary active external writes remain unmeasured. The product change can be reverted without a library migration.

## Results and decision

The manager accepts a current genuine settings read while the prompt read is still pending. Workspace controls and the save handler require confirmed settings. The existing generation, active-write and acknowledgement reconciliation still govern refreshes. Awaited prompt-list readiness and its Retry remain available.

The exact fixed baseline improves from 1/3 and 18/28 to 3/3 and 28/28. With the populated list held, the controls show real `::` and Ask. The one actual Theme save preserves every other setting. With settings held, disabled controls send zero writes. After a real response, the later deliberate Theme edit sends one write with all other fields exact. The ordinary control retains its successful behavior. [Fixed comparison](../evaluations/startup-settings-authority-v1/fixed/)

The independent unavailable-settings journey improves from 8/10 to 10/10. The initial hold and subsequent failure leave stored custom settings intact. Actual Retry confirms them, then one deliberate Theme edit preserves trigger, Ask mode, disabled hosts, favorites and variable memory. No synthetic reset is needed on the candidate. [Independent review](../evaluations/startup-settings-authority-v1/independent/candidate-review.md)

The accepted production distribution is byte exact to the reviewed candidate. Natural trigger typing, acknowledgement recovery, manager readiness, popup and import suites all pass. Root types, 268 unit tests, 10 scoped headless smoke tests, package policy, CLI build and offline VS Code checks pass. Eight optional IndexedDB cases remain skipped. [Integrated receipt](../evaluations/startup-settings-authority-v1/integrated-verification.json)

The experiments use synthetic settings and explicit headless browser response holds. They measure exact authority and storage outcomes. Human incidence, timing and native UI remain open. The technical work from checkpointed design through integration occupied about five observed minutes. A wall-clock discontinuity moved the session from 17:49 to 22:39. The expired checkpoint closed and the reviewed ledger, product files and package were verified before completing the decision record in the next checkpoint. The gap has no attributable work or cost record. Tokens and monetary cost were unavailable.

## Evaluation method update

Hold each read independently when one screen uses multiple data sources. A successful settings response and a held prompt list still permit a safe preference edit once settings are adopted. A held settings response with the same prompt list already available must forbid an unconfirmed save. Compare actual outgoing payloads and durable unrelated preferences in both configurations. The independent criticism skill records the distinction.
