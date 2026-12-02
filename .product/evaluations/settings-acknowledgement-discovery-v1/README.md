# Settings acknowledgement uncertainty discovery

Bounded synthetic observation on accepted O72 `90155f353d631751aa53f57d2d2a38c32c5fee1d`, options bundle SHA `a6fefbd3a191a289203b307283c0dd6ed32ac8b9d1230b34e9de5260fe66a0be`. [First raw](first-results.json) and [reproducer](run.mjs) retain actual MV3 background replies, direct storage reads, manager state and controls. No product or main-ledger changes.

```sh
node .product/evaluations/settings-acknowledgement-discovery-v1/run.mjs EXACT_SOURCE_ROOT EXACT_REVISION NEW_JSON
```

Actual packaged extension runs in explicitly headless Chromium with an owned disposable profile. Each case starts with confirmed trigger;; and light theme in its synthetic extension store. Actual manager Trigger editing requests!?. A page-local adapter changes only the response delivery under test. A separate unmodified manager page queries real SETTINGS_GET and chrome.storage.local.get, never replacing background persistence. Settings are synthetic and telemetry stays disabled.

In the lost-acknowledgement case, the real SETTINGS_SAVE is dispatched and its genuine ok:true background reply is captured before a local synthetic ok:false response reaches the initiating manager. Actual durable storage and SETTINGS_GET both contain!?. Genuine storage-change callbacks for this manager are held separately to observe the response state, then the original callbacks and their exact arguments are restored and delivered. Two queued notifications resume normal source refresh. This controlled delay is distinct from the lost reply; neither changes stored data.

| Synthetic case | Visible Trigger | Real saved trigger | Confirmed reuse cue before callbacks | Alert | After callbacks restored |
| --- | --- | --- | --- | --- | --- |
| Real write succeeds, reply delivered as failure | !? | !? | ;;summarize-chapter | Settings not saved. Edit the setting again to retry. | Cue becomes!?summarize-chapter; failure alert persists |
| Local rejection without dispatch | !? | ;; | ;;summarize-chapter | Same failure alert | No real callbacks exist; store/cue remain;; |
| Ordinary successful response | !? | !? | !?summarize-chapter | None | Cue/store remain!?; no alert |

Thus the categorical failure alert contradicts actual successful storage in the controlled uncertain-acknowledgement ordering. After normal storage refresh, the manager's confirmed cue agrees with the new saved trigger while the unchanged alert still claims it was not saved. This is not evidence that writes are lost or that ordinary failures save data. The no-write case remains an appropriate unsaved-draft warning. Observed edit requests are one per case, with no implicit save retry.

In the accepted options source, updateSettings reports SETTINGS_SAVE_ERROR for a rejected response and keeps the local draft. load can refresh confirmed settings/cues, but does not reconcile that error with subsequent confirmation of the desired fields. This is a source-supported explanation, not a demonstrated solution. A possible later hypothesis should distinguish a known no-write rejection from an uncertain acknowledgement, avoid categorical claims until confirmation, and clear/revise a stale failure when exact desired settings are later confirmed. It must preserve newer local drafts, save ordering, no-write recovery and existing O70/O71 controls; never blindly replay an uncertain save.

All three manager cases have no page errors and intact clipboard guards with zero measured calls. Owned guard-denial preflight is separate and exercises only local replacements. Browser/profile cleanup completed. No visible app, OS input/window-focus, user profile, real clipboard or external service was used. Actual interfaces were exercised with browser-local synthetic editing only. No adoption, frequency, user satisfaction, real-world failure rate or transport-fault prevalence is inferred. The normal storage refresh is actual source load triggered by restored real callback receipts, not a mocked settings response. The no-write control has no notification to replay, which is explicitly distinct.
