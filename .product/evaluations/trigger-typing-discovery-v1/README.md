# Trigger typing discovery

Material input-loss behavior occurred in the actual accepted O69 manager with unmodified runtime handlers. In the original bounded run, sequential `@!` and a single fill `@!` settled exactly. Sequential `::` did not: the first trusted native input value was `:`, but the second was `;;:`, and both visible and actual saved trigger settled as `;;:`. The saved browser cue correctly reflected that wrong saved value. No held or mocked reply was needed.

A separately labelled matching single-fill `::` control then settled exactly as `::` with the correct cue. The original failed case was not rerun or replaced. There were no observer exceptions, browser page errors or clipboard calls, and all owned profiles/browsers closed and were removed.

| Probe | Actual native input values | Settled visible and saved trigger | Actual saved cue |
| --- | --- | --- | --- |
| Sequential `@!` | `@`, `@!` | `@!` | `@!summarize-chapter` |
| Single fill `@!` | `@!` | `@!` | `@!summarize-chapter` |
| Sequential `::` | `:`, `;;:` | `;;:` | `;;:summarize-chapter` |
| Separate single fill `::` | `::` | `::` | `::summarize-chapter` |

This is a synthetic correctness observation, not a frequency estimate. Playwright sequential typing used its default zero added delay. The two colon input events were one millisecond apart. Those browser-protocol events were trusted inside the headless page, not physical OS keyboard events or a model of typical human typing cadence. The failure occurring in one sequence while another passes supports an asynchronous-order hypothesis, not a claim that punctuation or this exact string always fails.

## Exact sequence and diagnosis

Every case starts from a confirmed visible/saved `;;`. Sequential probes click the Trigger control, select all using the platform shortcut and type the requested two characters. The single-fill probes use one actual trusted input containing both characters. The observer records keydown and native input before React handlers, post-input timers/frames and real storage-change events. It independently reads saved settings after350ms and another150ms, also checking rendered executable codes.

In the failed original trace, the first colon input has value `:` at timestamp1796229352917. At2918 the real storage change reports saved `:`, while the visible field is still `;;`. The second colon key then produces native input value `;;:`. That value is actually saved, with the cue remaining coherent with the saved state. This is not merely a stale screenshot or failed key delivery.

The exact accepted source binds Sidebar’s Trigger value directly to confirmed settings and starts an asynchronous onSettings update on each input. App.updateSettings awaits SETTINGS_SAVE before setSettings. There is no synchronous local text draft update, so the controlled field can restore the previous confirmed value between characters. The next native input then builds on the wrong base. This source diagnosis is consistent with the recorded actual field/storage values.

A bounded prospective experiment should separate the currently edited trigger text from confirmed preferences, keep the final desired sequence intact, and retain correct saved-cue confirmation semantics. Simply making the cue optimistic could undermine O69’s confirmed-settings guarantee. Exact per-input/native values and out-of-order confirmations deserve distinct controls. Other preference fields, errors and concurrency effects are not tested here.

## Evaluation lesson and scope

A fill-only custom-trigger control passes while the sequential path fails. Tests that supply the complete string in one input cannot establish ordinary multi-event editing correctness. Future settings benchmarks should preserve exact native per-input values, actual saved settings and cue coherence separately. There is no retrospective change to O69’s accepted cue results; that cue is correct in these observations, and this discovery does not establish when the existing editor behavior originated.

The profile is fresh and contains only product seed records. No user library or account is read. Actual MV3 manager/background/local storage run unchanged from accepted revisionae37079a92d48fe03ad9227efa232f6390169ea6, archive `/tmp/promptdeck-069-final-accepted-X5xLoK`. Options digest and Chromium version are in each raw receipt. Runtime sendMessage and replies are not overridden; a read-only SETTINGS_GET supplies final independent validation, and real storage onChanged is observed without modifying it.

Clipboard APIs and copy/cut are denied and preflighted in the actual manager main realm. No ordinary host composer or content-script clipboard route is used. No native app/window, OS input/focus, user profile, download or real clipboard backend is accessed. CPU, memory, human task time, natural incidence and AT speech are unmeasured.

## Reproduce separately

```
node .product/evaluations/trigger-typing-discovery-v1/run-real.mjs /tmp/promptdeck-069-final-accepted-X5xLoK NEW_OUTPUT.json
node .product/evaluations/trigger-typing-discovery-v1/run-fill-colon.mjs /tmp/promptdeck-069-final-accepted-X5xLoK NEW_CONTROL_OUTPUT.json
```

These are the exact executed observers. Their first raw receipts remain `real-first.json` and `fill-colon-control.json`. No amplification with held confirmations was performed because real runtime already supplied a concrete failure and matching fill control. Outcomes may vary with event timing; do not replay until failure or choose favorable runs. All child resources are closed.
