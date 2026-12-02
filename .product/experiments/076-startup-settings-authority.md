# 076. Confirm settings independently before initial manager writes

## Evidence and hypothesis

The manager receives a genuine settings response with custom `::`, Ask insertion, a disabled synthetic host, favorites and variable memory off. Its populated prompt reply is held separately. The settings controls remain enabled with the default values while that prompt response is pending. An actual Theme-only edit sends the defaults for the other fields and overwrites the already stored preferences. An ordinary Theme-only edit after both real reads preserves each preference. [Discovery and exact storage receipts](../evaluations/startup-settings-authority-discovery-v1/)

Adopt genuine settings as soon as their own read is confirmed. Enable settings edits from that confirmed value, without waiting for unrelated prompt rows. When settings themselves are unknown, prevent a default-derived save and keep the current recovery route. The step from a deliberate Theme edit to a real write should preserve the confirmed unrelated preferences.

## Challenge and validation

Use the existing settings store, Workspace card, load ordering and save queue. Keep both read boundaries and avoid trusting a default or a superseded response. Preserve settings responsiveness when settings are actually confirmed and the prompt library is still loading. A pending or rejected settings read must not produce writes. Once a real read confirms the settings, the controls should show them and permit the intended edit. No schema, dependency, new save control or general transaction guarantee is needed.

Freeze a settings-confirmed/real populated list held case and a normal loaded control. Use the actual Theme field and verify the exact worker requests, durable snapshot and all unrelated preferences, including the disabled synthetic host. Hold the settings reply separately in another case. Check that actual input cannot cause a write until confirmation and that one deliberate later edit preserves all fields. Independently challenge an unavailable initial settings read and the existing real Retry once possible. Keep O75 truthful library states, O71 settings typing, O74 recovery and actual later edits as regression guards. Use explicit isolated headless browsers, no real hosts or credentials, and no clipboard.

The injected ordering establishes the stored overwrite. Natural frequency, user cadence and arbitrary active external writes remain unmeasured. The product change can be reverted without a library migration.
