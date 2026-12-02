# Fixed startup settings authority v1

Prepared before baseline/candidate execution under preregistration f79cea6. Extends the two-case actual-MV3 discovery with one separately held-settings case. No product code or main ledger is changed.

```sh
node .product/evaluations/startup-settings-authority-v1/fixed/run.mjs EXACT_SOURCE_ROOT EXACT_REVISION NEW_RAW_JSON
node .product/evaluations/startup-settings-authority-v1/fixed/score.mjs NEW_RAW_JSON NEW_SCORE_JSON
```

Fixed three-case shape: held populated PROMPTS_LIST with genuine settings delivered first; ordinary loaded control; held genuine SETTINGS_GET while populated prompts are delivered normally. The same synthetic seeded preferences and actual Theme Select are used. Only the first matching genuine successful response is delayed at delivery; original settings/prompt bytes and background persistence are untouched. Separate actual reads and direct storage snapshots establish durable values. Owned guarded headless profile only, no real sites/credentials/clipboard/user profile or OS input/window-focus devices.

In the held-list case, settings must already be visibly authoritative and editing must remain possible; a deliberate dark Theme change must preserve every other field. Ordinary loaded behavior has the same outcome. In the held-settings case, attempt an actual Theme change to system only if the real control is enabled; disabled/nonactionable state is accepted without forcing an event. Before genuine settings delivery, there must be zero real SETTINGS_SAVE requests. Release the original reply, then perform an actual later dark Theme edit. Its request, actual durable snapshot and final visible settings must retain all seeded preferences. The test does not mandate a particular control design, count, unknown default display or read mechanism. Safe queued intent is not prohibited: after confirmation at most one previously attempted system edit may occur, followed by exactly one later dark edit. No default-derived request is allowed. No input event is fabricated onto a disabled control.

Each deliberate edit is observed through actual save receipts; all unrelated keys are compared deeply, including dummy disabled host/favorite, Ask insertion, custom trigger, variable memory and telemetry. The unknown-settings pre-release observation is separate from final correctness. First replies must be released intact. Score has three conjunctive cases and28 predicates; no timing or prevalence claim. Original O74 discovery stays separate. The exact post-O75 comparator must be supplied before running this frozen pair.

Syntax checks only have run during preparation. Preserve first raw if an observer fault occurs; no candidate repair or threshold relaxation is allowed. The script waits for visible manager/real delivery and browser-local frame settling within existing five-second observation bounds, not product latency acceptance. Independent unavailable-settings/Retry and O71/O74/O75 regressions remain separate validation requirements. All owned resources close/remove in finally; native clipboard denial preflight calls only local replacements.

## Exact O75 first baseline

Accepted `acc9f5bf0970a8d6d901ea0aa2f5ebee27c8b355`, options SHA `fba1265cc1a371723680a0be8d298cd0f84073cb1bda45950a142ce020665e27`, passes1/3 cases and18/28 predicates on the unchanged first run. [Raw](baseline-first.json) and [score](baseline-first-score.json) preserve every actual reply/request/store snapshot and per-case result. No observer error or repair occurred.

Ordinary loaded editing preserves all seeded preferences. Settings-first/list-held still displays defaults and writes one default-derived dark save over unrelated confirmed settings. Settings-held permits a system edit before confirmation and actually writes default-derived settings; after release, a later dark edit still saves the wrong unrelated preferences. It emits two writes, corresponding to the two explicit edits, rather than an autonomous extra retry. All held responses are released intact, all guards remain intact with zero measured clipboard calls, all page-error arrays are empty and the owned profile/browser is closed/removed. This exact baseline is the paired comparator; no product, checker or ledger edits occurred.

## First O76 candidate comparison

Exact candidate `04cc0026b664120e02fcbb174334695539d42410`, options SHA `16c3aa166a7d48a010d8a5f93778a52ea6fd74bc1a6d0c84237f376a81ad5c55`, passes3/3 cases and28/28 predicates against baseline04abba3 at1/3,18/28. First raw, score and provenance are preserved as candidate-first*.json. Runner/scorer match frozen1f17fd7 byte-for-byte; no observer fault, repair or repeat occurred.

Settings-first/list-held now starts with visible:: and Ask, and Theme is enabled. One actual dark edit preserves every unrelated preference in the request and durable store. Ordinary loaded editing likewise retains one correct save. With SETTINGS_GET held, Theme is actually disabled and zero saves occur before confirmation; after the original genuine reply is released, a later actual dark edit writes once with all seeded preferences intact. Final controls, actual settings read and direct durable snapshots agree. Every held reply is released; all page errors/clipboard call arrays are empty, guard identities intact and owned profile/browser closed/removed.

The registered fixed startup-authority contract passes on these synthetic orderings. Independent unavailable-read/Retry and existing O71/O74/O75 regressions remain separate requirements; this is no claim about startup speed, natural incidence or arbitrary simultaneous external writes. No product or ledger was edited by this evaluation.
