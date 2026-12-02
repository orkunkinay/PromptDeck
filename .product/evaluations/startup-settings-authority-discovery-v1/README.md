# Startup settings authority discovery

Two bounded synthetic actual-MV3 cases on accepted O74 `bd5bdd1fc8c417160d14cc17d09dccb6a16560b5`, options SHA `8ddbc7b94f435843a08b1bfc585eb5834104a798fbf0135cf7d11f5613c7a197`. [First raw](first-results.json) and [reproducer](run.mjs) retain genuine background replies, requested settings and direct durable storage. No product or ledger changes.

```sh
node .product/evaluations/startup-settings-authority-discovery-v1/run.mjs EXACT_SOURCE_ROOT EXACT_REVISION NEW_JSON
```

An owned extension store starts with trigger::, insertion Ask, light theme, a dummy disabled hostname, a dummy hostname's favorite pointing to the actual seeded prompt, rememberVariableValues false and telemetry false. No dummy hostname is visited. A separate owned manager seeds these preferences through the real background service. The test manager's native runtime adapter holds only its first genuinely successful, populated PROMPTS_LIST reply at delivery. Its genuine SETTINGS_GET reply is delivered normally and recorded with all nondefault fields. Nothing replaces the stored settings or synthesizes a read response.

During that list wait, the actual visible Theme control remains enabled. The user changes only Theme to dark through the native HTML Select interface. The real outgoing SETTINGS_SAVE and durable settings show:

| Setting | Seeded/genuine SETTINGS_GET | Theme-only save with populated-list reply held | No-hold ordinary save |
| --- | --- | --- | --- |
| Theme | light | dark | dark |
| Trigger | :: | ;; | :: |
| Insertion | ask | prefer-direct | ask |
| Disabled hosts | synthetic-disabled.invalid | empty | preserved |
| Favorites | synthetic-favorite.invalid→seed prompt | empty | preserved |
| Remember variables | false | true | false |
| Telemetry | false | false | false |

Exactly one real local SETTINGS_SAVE occurs in each case. The held-case Trigger control still shows default;; before the edit despite the already-delivered genuine settings reply. The first populated list reply is then released intact; its receipt records release/delivery. Saved preferences remain overwritten rather than recovering the original values. Ordinary no-hold setup waits for the real populated manager and confirmed:: control before applying the identical Theme edit, preserving all unrelated nondefaults.

Source explanation: options App.load awaits Promise.all of PROMPTS_LIST and SETTINGS_GET before updating confirmedSettingsRef. While the prompt reply is pending, that ref still contains UI defaults and updateSettings spreads it into a full SETTINGS_SAVE. A fast genuine settings read alone does not establish authority for the current write path. This is a specific synthetic startup ordering, not a claim about ordinary load speed, site prevalence or user satisfaction. No timing threshold was tested. O75 prompt-readiness controls and O71/O74 acknowledged/unacknowledged draft behavior remain separate.

A possible later experiment should prevent a user edit from substituting unrelated defaults before settings are authoritative. A narrow read-only confirmation, separately owned field patch, or temporarily nonactionable controls may be alternatives; preregister intended visible/edit behavior and preserve queued user intent before choosing an implementation. Require exact unrelated durable preferences, one deliberate Theme edit outcome, independent delayed-settings and refresh/read-failure challenges, and unchanged no-hold behavior. Do not weaken existing settings generation or uncertainty protections.

Both cases have intact owned clipboard guards, zero measured clipboard calls and no page errors. Guard denial preflight touches only local replacements. Explicit headless Chromium uses a disposable isolated profile, actual packaged extension and synthetic controls/store. No OS keyboard/mouse/window-focus, visible application, user profile, real clipboard, remote page or external operation is used. Browser/profile closed and removed. This discovery adds no product implementation or release.
